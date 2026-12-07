package expo.modules.cloudboxnative

import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record
import java.io.IOException
import java.security.MessageDigest
import java.security.cert.Certificate
import java.security.cert.CertificateException
import java.security.cert.X509Certificate
import java.util.concurrent.TimeUnit
import javax.net.ssl.SSLContext
import javax.net.ssl.X509TrustManager
import okhttp3.Call
import okhttp3.Callback
import okhttp3.EventListener
import okhttp3.Headers
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.Response

// Cloud Box's native module (ADR 0011). Android is only the test bed; the
// iOS side in ios/CloudboxNativeModule.swift is the product. Nothing here
// logs: URLs carry ids and bodies carry ciphertext.

class RequestRecord : Record {
  @Field var url: String = ""
  @Field var method: String = "GET"
  @Field var headers: Map<String, String> = emptyMap()
  @Field var certSha256: String = ""
  @Field var timeoutMs: Double = 60_000.0
}

class ResponseRecord : Record {
  @Field var status: Int = 0
  @Field var headers: Map<String, String> = emptyMap()
  @Field var body: ByteArray = ByteArray(0)
}

private val PIN = Regex("^[0-9a-f]{64}$")
private val BODY_METHODS = setOf("POST", "PUT", "PATCH")

private fun sha256Hex(der: ByteArray): String =
  MessageDigest.getInstance("SHA-256").digest(der).joinToString("") { "%02x".format(it) }

/** True only when the leaf certificate's DER hashes to pin (constant-time compare). */
private fun leafMatches(chain: Array<out Certificate>?, pin: String): Boolean {
  val leaf = chain?.firstOrNull() ?: return false
  return MessageDigest.isEqual(sha256Hex(leaf.encoded).toByteArray(), pin.toByteArray())
}

/** Trusts exactly one certificate: the box's, by the SHA-256 of its DER. */
private class PinnedTrustManager(private val pin: String) : X509TrustManager {
  override fun checkClientTrusted(chain: Array<X509Certificate>, authType: String) {
    throw CertificateException("client certificates are not used")
  }

  override fun checkServerTrusted(chain: Array<X509Certificate>, authType: String) {
    if (!leafMatches(chain, pin)) throw CertificateException("not the box certificate")
  }

  override fun getAcceptedIssuers(): Array<X509Certificate> = emptyArray()
}

/**
 * Set once the request's headers start going out. A failure before that
 * (DNS, connect, TLS, a certificate that is not the pin) never reached the
 * box, so JS may try another address (ERR_CONNECT); after it, the box may
 * have acted on the request, so it must not be sent again (ERR_NETWORK).
 */
private class Sent {
  @Volatile var started = false
}

private object MarkSent : EventListener() {
  override fun requestHeadersStart(call: Call) {
    call.request().tag(Sent::class.java)?.started = true
  }
}

private fun pinnedClient(pin: String, timeoutMs: Long): OkHttpClient {
  val trust = PinnedTrustManager(pin)
  val tls = SSLContext.getInstance("TLS").apply { init(null, arrayOf(trust), null) }
  return OkHttpClient.Builder()
    .sslSocketFactory(tls.socketFactory, trust)
    // The box is reached by IP or cloudbox.local, so the name is not checked;
    // the pin is, again, on the session the trust manager accepted.
    .hostnameVerifier { _, session -> leafMatches(session.peerCertificates, pin) }
    .followRedirects(false)
    .followSslRedirects(false)
    .retryOnConnectionFailure(false)
    .cache(null)
    .eventListener(MarkSent)
    .callTimeout(timeoutMs, TimeUnit.MILLISECONDS)
    .connectTimeout(minOf(timeoutMs, 10_000L), TimeUnit.MILLISECONDS)
    .build()
}

class CloudboxNativeModule : Module() {
  // One client per pin and timeout, so connections are reused between calls.
  private val clients = mutableMapOf<Pair<String, Long>, OkHttpClient>()

  @Synchronized
  private fun client(pin: String, timeoutMs: Long): OkHttpClient =
    clients.getOrPut(pin to timeoutMs) { pinnedClient(pin, timeoutMs) }

  override fun definition() = ModuleDefinition {
    Name("CloudboxNative")

    // The body is its own argument: a Uint8Array converts to ByteArray only
    // as an argument (JSI), not inside a record (bridge map).
    AsyncFunction("request") { r: RequestRecord, bytes: ByteArray?, promise: Promise ->
      val request = try {
        if (!PIN.matches(r.certSha256)) throw IllegalArgumentException("pin")
        if (!r.url.startsWith("https://")) throw IllegalArgumentException("scheme")
        val method = r.method.uppercase()
        val body = bytes?.toRequestBody(null)
          ?: if (method in BODY_METHODS) ByteArray(0).toRequestBody(null) else null
        val headers = Headers.Builder().apply { r.headers.forEach { (k, v) -> add(k, v) } }.build()
        Request.Builder().url(r.url).method(method, body).headers(headers)
          .tag(Sent::class.java, Sent()).build()
      } catch (e: Exception) {
        promise.reject("ERR_REQUEST", "invalid request", null)
        return@AsyncFunction
      }
      val timeout = r.timeoutMs.toLong().coerceIn(1_000L, 600_000L)
      client(r.certSha256, timeout).newCall(request).enqueue(object : Callback {
        override fun onFailure(call: Call, e: IOException) {
          // Covers a wrong certificate too. No host or cause is passed on.
          val sent = call.request().tag(Sent::class.java)?.started ?: true
          promise.reject(if (sent) "ERR_NETWORK" else "ERR_CONNECT", "request failed", null)
        }

        override fun onResponse(call: Call, response: Response) {
          response.use {
            try {
              val out = ResponseRecord()
              out.status = it.code
              out.headers = it.headers.names().associate { name ->
                name.lowercase() to it.headers.values(name).joinToString(", ")
              }
              out.body = it.body?.bytes() ?: ByteArray(0)
              promise.resolve(out)
            } catch (e: Exception) {
              // Anything (a body too large for memory included) must still
              // settle the JS promise.
              promise.reject("ERR_NETWORK", "request failed", null)
            }
          }
        }
      })
    }
  }
}
