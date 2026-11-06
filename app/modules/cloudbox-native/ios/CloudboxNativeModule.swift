import CryptoKit
import ExpoModulesCore
import Foundation

// Cloud Box's native module (ADR 0011): HTTPS that trusts only the box's
// certificate, by the SHA-256 of its DER. Nothing here logs: URLs carry ids
// and bodies carry ciphertext.

struct RequestRecord: Record {
  @Field var url: String = ""
  @Field var method: String = "GET"
  @Field var headers: [String: String] = [:]
  @Field var certSha256: String = ""
  @Field var timeoutMs: Double = 60_000
}

struct ResponseRecord: Record {
  @Field var status: Int = 0
  @Field var headers: [String: String] = [:]
  @Field var body: Data = Data()
}

private func isPin(_ s: String) -> Bool {
  s.count == 64 && s.allSatisfy { ("0"..."9").contains($0) || ("a"..."f").contains($0) }
}

/** Compares without stopping at the first difference. */
private func sameBytes(_ a: String, _ b: String) -> Bool {
  let x = Array(a.utf8), y = Array(b.utf8)
  guard x.count == y.count else { return false }
  var diff: UInt8 = 0
  for i in 0..<x.count { diff |= x[i] ^ y[i] }
  return diff == 0
}

/**
 * Accepts a server trust only when the leaf certificate hashes to the pin.
 * The host name is not checked (the box is reached by IP or cloudbox.local).
 * Anything else is cancelled; there is no fallback to the system's trust.
 */
final class PinningDelegate: NSObject, URLSessionTaskDelegate {
  private let pin: String

  init(pin: String) {
    self.pin = pin
  }

  func urlSession(
    _ session: URLSession,
    didReceive challenge: URLAuthenticationChallenge,
    completionHandler: @escaping @Sendable (URLSession.AuthChallengeDisposition, URLCredential?) -> Void
  ) {
    guard challenge.protectionSpace.authenticationMethod == NSURLAuthenticationMethodServerTrust,
      let trust = challenge.protectionSpace.serverTrust,
      let chain = SecTrustCopyCertificateChain(trust) as? [SecCertificate],
      let leaf = chain.first
    else {
      completionHandler(.cancelAuthenticationChallenge, nil)
      return
    }
    let der = SecCertificateCopyData(leaf) as Data
    let hex = SHA256.hash(data: der).map { String(format: "%02x", $0) }.joined()
    if sameBytes(hex, pin) {
      completionHandler(.useCredential, URLCredential(trust: trust))
    } else {
      completionHandler(.cancelAuthenticationChallenge, nil)
    }
  }

  // The box never redirects; a redirect is returned to JS as is, not followed.
  func urlSession(
    _ session: URLSession,
    task: URLSessionTask,
    willPerformHTTPRedirection response: HTTPURLResponse,
    newRequest request: URLRequest,
    completionHandler: @escaping @Sendable (URLRequest?) -> Void
  ) {
    completionHandler(nil)
  }
}

/// Errors that mean the request never reached the box: no route, no
/// connection, no TLS, or a certificate that is not the pin (the challenge
/// was cancelled). JS may try another address only after these.
private let connectCodes: Set<Int> = [
  NSURLErrorCannotFindHost, NSURLErrorCannotConnectToHost, NSURLErrorDNSLookupFailed,
  NSURLErrorNotConnectedToInternet, NSURLErrorSecureConnectionFailed,
  NSURLErrorServerCertificateUntrusted, NSURLErrorServerCertificateHasBadDate,
  NSURLErrorServerCertificateHasUnknownRoot, NSURLErrorServerCertificateNotYetValid,
  NSURLErrorClientCertificateRejected, NSURLErrorClientCertificateRequired,
  NSURLErrorCancelled, NSURLErrorAppTransportSecurityRequiresSecureConnection,
]

private func failureCode(_ error: Error, _ task: URLSessionTask) -> String {
  let code = (error as NSError).code
  if connectCodes.contains(code) { return "ERR_CONNECT" }
  // A timeout before any body byte went out is a dead address (a stale IP
  // that drops packets), unless the request had no body to count.
  if code == NSURLErrorTimedOut && task.countOfBytesSent == 0 && task.countOfBytesExpectedToSend > 0 {
    return "ERR_CONNECT"
  }
  if code == NSURLErrorTimedOut, let m = task.originalRequest?.httpMethod, m == "GET" || m == "HEAD" {
    return "ERR_CONNECT"
  }
  return "ERR_NETWORK"
}

/// Longest wait with nothing received or sent, connecting included, so a
/// dead address gives way to the next one quickly (Review Focus 4).
private let idleTimeout: TimeInterval = 20

/// One session per pin and total timeout: connections are reused, and a
/// session's TLS sessions only ever come from its own pinned handshakes.
private final class Sessions: @unchecked Sendable {
  private var byKey: [String: URLSession] = [:]
  private let lock = NSLock()

  func session(pin: String, timeout: TimeInterval) -> URLSession {
    lock.lock()
    defer { lock.unlock() }
    let key = "\(pin)/\(timeout)"
    if let s = byKey[key] { return s }
    let config = URLSessionConfiguration.ephemeral
    config.urlCache = nil
    config.httpCookieStorage = nil
    config.httpShouldSetCookies = false
    config.timeoutIntervalForRequest = min(idleTimeout, timeout)
    config.timeoutIntervalForResource = timeout
    config.waitsForConnectivity = false
    // The session keeps its delegate for as long as it lives.
    let s = URLSession(configuration: config, delegate: PinningDelegate(pin: pin), delegateQueue: nil)
    byKey[key] = s
    return s
  }
}

/// Lets the completion handler see its own task (for bytes sent).
private final class TaskRef: @unchecked Sendable {
  var task: URLSessionTask?
}

public class CloudboxNativeModule: Module {
  private let sessions = Sessions()

  public func definition() -> ModuleDefinition {
    Name("CloudboxNative")

    // The body is its own argument: a Uint8Array converts to Data only as an
    // argument, not inside a record.
    AsyncFunction("request") { (r: RequestRecord, body: Data?, promise: Promise) in
      guard isPin(r.certSha256), let url = URL(string: r.url), url.scheme == "https" else {
        promise.reject("ERR_REQUEST", "invalid request")
        return
      }
      let timeout = min(max(r.timeoutMs, 1_000), 600_000) / 1_000
      var req = URLRequest(
        url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: min(idleTimeout, timeout))
      req.httpMethod = r.method.uppercased()
      for (k, v) in r.headers { req.setValue(v, forHTTPHeaderField: k) }
      req.httpBody = body
      req.httpShouldHandleCookies = false

      let session = sessions.session(pin: r.certSha256, timeout: timeout)
      let ref = TaskRef()
      let task = session.dataTask(with: req) { data, response, error in
        // A wrong certificate ends here too. No host or cause is passed on.
        if let error = error {
          let code = ref.task.map { failureCode(error, $0) } ?? "ERR_NETWORK"
          promise.reject(code, "request failed")
          return
        }
        guard let http = response as? HTTPURLResponse else {
          promise.reject("ERR_NETWORK", "request failed")
          return
        }
        var headers: [String: String] = [:]
        for (k, v) in http.allHeaderFields {
          headers[String(describing: k).lowercased()] = String(describing: v)
        }
        var out = ResponseRecord()
        out.status = http.statusCode
        out.headers = headers
        out.body = data ?? Data()
        promise.resolve(out)
      }
      ref.task = task
      task.resume()
    }
  }
}
