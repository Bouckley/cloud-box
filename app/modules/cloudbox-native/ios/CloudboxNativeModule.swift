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
  @Field var body: Data? = nil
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
    completionHandler: @escaping (URLSession.AuthChallengeDisposition, URLCredential?) -> Void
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
    completionHandler: @escaping (URLRequest?) -> Void
  ) {
    completionHandler(nil)
  }
}

public class CloudboxNativeModule: Module {
  public func definition() -> ModuleDefinition {
    Name("CloudboxNative")

    AsyncFunction("request") { (r: RequestRecord, promise: Promise) in
      guard isPin(r.certSha256), let url = URL(string: r.url), url.scheme == "https" else {
        promise.reject("ERR_REQUEST", "invalid request")
        return
      }
      let timeout = min(max(r.timeoutMs, 1_000), 600_000) / 1_000
      var req = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: timeout)
      req.httpMethod = r.method.uppercased()
      for (k, v) in r.headers { req.setValue(v, forHTTPHeaderField: k) }
      req.httpBody = r.body
      req.httpShouldHandleCookies = false

      let config = URLSessionConfiguration.ephemeral
      config.urlCache = nil
      config.httpCookieStorage = nil
      config.timeoutIntervalForRequest = timeout
      config.timeoutIntervalForResource = timeout
      config.waitsForConnectivity = false
      // The session keeps its delegate until it is invalidated below.
      let session = URLSession(configuration: config, delegate: PinningDelegate(pin: r.certSha256), delegateQueue: nil)

      session.dataTask(with: req) { data, response, error in
        defer { session.finishTasksAndInvalidate() }
        // A wrong certificate ends here too. No host or cause is passed on.
        guard error == nil, let http = response as? HTTPURLResponse else {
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
      }.resume()
    }
  }
}
