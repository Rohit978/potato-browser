package com.potato.browser

import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL

object TessAiClient {
    private const val GROQ_BASE = "https://api.groq.com/openai/v1"
    private val NON_CHAT_RE = Regex("whisper|tts|orpheus|guard|safeguard|embed|rerank|moderation", RegexOption.IGNORE_CASE)

    @Volatile
    private var keyOffset = 0

    fun fetchModels(keys: List<String>): List<String> {
        if (keys.isEmpty()) return emptyList()
        for (attempt in keys.indices) {
            val key = keys[(keyOffset + attempt) % keys.size]
            try {
                val conn = (URL("$GROQ_BASE/models").openConnection() as HttpURLConnection).apply {
                    requestMethod = "GET"
                    setRequestProperty("Authorization", "Bearer $key")
                    connectTimeout = 10000
                    readTimeout = 10000
                }
                if (conn.responseCode in listOf(401, 429)) continue
                if (conn.responseCode in 200..299) {
                    val body = BufferedReader(InputStreamReader(conn.inputStream)).use { it.readText() }
                    val data = JSONObject(body).optJSONArray("data") ?: JSONArray()
                    val models = mutableListOf<String>()
                    for (i in 0 until data.length()) {
                        val id = data.getJSONObject(i).optString("id")
                        if (id.isNotBlank() && !NON_CHAT_RE.containsMatchIn(id)) models.add(id)
                    }
                    return models
                }
            } catch (_: Exception) {}
        }
        return emptyList()
    }

    fun askGroq(keys: List<String>, model: String, systemPrompt: String, userPrompt: String): Result<String> {
        if (keys.isEmpty()) {
            return Result.failure(IllegalStateException("Add a Groq API key in Settings -> Groq Keys."))
        }
        var lastError = "Groq request failed"
        for (attempt in keys.indices) {
            val idx = (keyOffset + attempt) % keys.size
            val key = keys[idx]
            try {
                val payload = JSONObject()
                    .put("model", model.ifBlank { "openai/gpt-oss-120b" })
                    .put("temperature", 0.35)
                    .put("max_tokens", 1400)
                    .put(
                        "messages",
                        JSONArray()
                            .put(JSONObject().put("role", "system").put("content", systemPrompt))
                            .put(JSONObject().put("role", "user").put("content", userPrompt))
                    )
                val conn = (URL("$GROQ_BASE/chat/completions").openConnection() as HttpURLConnection).apply {
                    requestMethod = "POST"
                    doOutput = true
                    setRequestProperty("Authorization", "Bearer $key")
                    setRequestProperty("Content-Type", "application/json")
                    connectTimeout = 15000
                    readTimeout = 30000
                }
                OutputStreamWriter(conn.outputStream, Charsets.UTF_8).use { it.write(payload.toString()) }
                val code = conn.responseCode
                if (code == 429 || code == 401) {
                    keyOffset = (idx + 1) % keys.size
                    lastError = "Key #${idx + 1} hit HTTP $code"
                    continue
                }
                if (code in 200..299) {
                    val body = BufferedReader(InputStreamReader(conn.inputStream)).use { it.readText() }
                    val msg = JSONObject(body).getJSONArray("choices").getJSONObject(0).getJSONObject("message")
                    var text = msg.optString("content", "")
                    text = text.replace(Regex("<think>[\\s\\S]*?</think>", RegexOption.IGNORE_CASE), "")
                    text = text.replace(Regex("<think>[\\s\\S]*$", RegexOption.IGNORE_CASE), "").trim()
                    if (text.isEmpty()) text = msg.optString("reasoning", "").trim()
                    return Result.success(text.ifBlank { "(No response returned)" })
                } else {
                    val err = conn.errorStream?.let { BufferedReader(InputStreamReader(it)).readText() } ?: "HTTP $code"
                    lastError = err.take(180)
                }
            } catch (e: Exception) {
                lastError = e.message ?: "Network error"
            }
        }
        return Result.failure(IllegalStateException(lastError))
    }
}
