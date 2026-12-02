package com.potato.browser

import android.content.Context
import android.content.SharedPreferences
import org.json.JSONArray
import org.json.JSONObject

data class SimpleBookmark(val title: String, val url: String)
data class HistoryEntry(val title: String, val url: String, val timestamp: Long)
data class CachedSearch(val query: String, val count: Int, val lastUsed: Long)

class BrowserStorage(context: Context) {
    private val prefs: SharedPreferences =
        context.getSharedPreferences("potato_browser_prefs", Context.MODE_PRIVATE)

    var searchEngine: String
        get() = prefs.getString("search_engine", "google") ?: "google"
        set(v) = prefs.edit().putString("search_engine", v).apply()

    var shieldsEnabled: Boolean
        get() = prefs.getBoolean("shields_enabled", true)
        set(v) = prefs.edit().putBoolean("shields_enabled", v).apply()

    var httpsOnly: Boolean
        get() = prefs.getBoolean("https_only", true)
        set(v) = prefs.edit().putBoolean("https_only", v).apply()

    var desktopMode: Boolean
        get() = prefs.getBoolean("desktop_mode", false)
        set(v) = prefs.edit().putBoolean("desktop_mode", v).apply()

    var textZoom: Int
        get() = prefs.getInt("text_zoom", 100)
        set(v) = prefs.edit().putInt("text_zoom", v.coerceIn(75, 160)).apply()

    var setupCompleted: Boolean
        get() = prefs.getBoolean("setup_completed", false)
        set(v) = prefs.edit().putBoolean("setup_completed", v).apply()

    var themeMode: String
        get() = prefs.getString("theme_mode", "system") ?: "system"
        set(v) = prefs.edit().putString("theme_mode", v).apply()

    var bottomOmnibar: Boolean
        get() = prefs.getBoolean("bottom_omnibar", false)
        set(v) = prefs.edit().putBoolean("bottom_omnibar", v).apply()

    var notificationsEnabled: Boolean
        get() = prefs.getBoolean("notifications_enabled", true)
        set(v) = prefs.edit().putBoolean("notifications_enabled", v).apply()

    var customHomeTitle: String
        get() = prefs.getString("custom_home_title", "POTATO") ?: "POTATO"
        set(v) = prefs.edit().putString("custom_home_title", v.trim().ifBlank { "POTATO" }).apply()

    var totalBlocked: Long
        get() = prefs.getLong("total_blocked", 0L)
        set(v) = prefs.edit().putLong("total_blocked", v).apply()

    var selectedGroqModel: String
        get() = prefs.getString("groq_model", "openai/gpt-oss-120b") ?: "openai/gpt-oss-120b"
        set(v) = prefs.edit().putString("groq_model", v).apply()

    fun getAllowlistedDomains(): Set<String> =
        prefs.getStringSet("allowlist", emptySet()) ?: emptySet()

    fun toggleAllowlist(domain: String): Boolean {
        val current = getAllowlistedDomains().toMutableSet()
        val nowDisabled = if (domain in current) {
            current.remove(domain); false
        } else {
            current.add(domain); true
        }
        prefs.edit().putStringSet("allowlist", current).apply()
        return !nowDisabled
    }

    fun getGroqKeys(): List<String> {
        val raw = prefs.getString("groq_keys", "") ?: ""
        return raw.split(',', '\n', ' ').map { it.trim() }.filter { it.isNotEmpty() }.distinct()
    }

    fun addGroqKeys(rawInput: String): List<String> {
        val incoming = rawInput.split(',', '\n', ' ').map { it.trim() }.filter { it.isNotEmpty() }
        val merged = (getGroqKeys() + incoming).distinct()
        prefs.edit().putString("groq_keys", merged.joinToString(",")).apply()
        return merged
    }

    fun removeGroqKey(key: String): List<String> {
        val next = getGroqKeys().filter { it != key }
        prefs.edit().putString("groq_keys", next.joinToString(",")).apply()
        return next
    }

    // Bookmarks
    fun getBookmarks(): List<SimpleBookmark> {
        val arr = JSONArray(prefs.getString("bookmarks_json", "[]") ?: "[]")
        return List(arr.length()) { i ->
            val o = arr.getJSONObject(i)
            SimpleBookmark(o.optString("title"), o.optString("url"))
        }
    }

    fun toggleBookmark(title: String, url: String): Boolean {
        val list = getBookmarks().toMutableList()
        val idx = list.indexOfFirst { it.url == url }
        val added = if (idx >= 0) {
            list.removeAt(idx); false
        } else {
            list.add(0, SimpleBookmark(title.ifBlank { url }, url)); true
        }
        val arr = JSONArray()
        list.take(150).forEach {
            arr.put(JSONObject().put("title", it.title).put("url", it.url))
        }
        prefs.edit().putString("bookmarks_json", arr.toString()).apply()
        return added
    }

    // History
    fun getHistory(): List<HistoryEntry> {
        val arr = JSONArray(prefs.getString("history_json", "[]") ?: "[]")
        return List(arr.length()) { i ->
            val o = arr.getJSONObject(i)
            HistoryEntry(o.optString("title"), o.optString("url"), o.optLong("ts"))
        }
    }

    fun recordHistory(title: String, url: String) {
        if (!url.startsWith("http")) return
        val list = getHistory().filter { it.url != url }.toMutableList()
        list.add(0, HistoryEntry(title.ifBlank { url }, url, System.currentTimeMillis()))
        val arr = JSONArray()
        list.take(200).forEach {
            arr.put(JSONObject().put("title", it.title).put("url", it.url).put("ts", it.timestamp))
        }
        prefs.edit().putString("history_json", arr.toString()).apply()
    }

    fun clearHistory() {
        prefs.edit().putString("history_json", "[]").putString("search_cache_json", "[]").apply()
    }

    // Cached Previous Searches
    fun getSearchCache(): List<CachedSearch> {
        val arr = JSONArray(prefs.getString("search_cache_json", "[]") ?: "[]")
        return List(arr.length()) { i ->
            val o = arr.getJSONObject(i)
            CachedSearch(o.optString("q"), o.optInt("c", 1), o.optLong("ts"))
        }
    }

    fun recordSearch(query: String) {
        val clean = query.trim().replace(Regex("\\s+"), " ").take(140)
        if (clean.isEmpty()) return
        val existing = getSearchCache()
        val prev = existing.firstOrNull { it.query.equals(clean, ignoreCase = true) }
        val next = listOf(CachedSearch(clean, (prev?.count ?: 0) + 1, System.currentTimeMillis())) +
            existing.filter { !it.query.equals(clean, ignoreCase = true) }
        val arr = JSONArray()
        next.take(80).forEach {
            arr.put(JSONObject().put("q", it.query).put("c", it.count).put("ts", it.lastUsed))
        }
        prefs.edit().putString("search_cache_json", arr.toString()).apply()
    }

    fun deleteSearch(query: String) {
        val next = getSearchCache().filter { !it.query.equals(query, ignoreCase = true) }
        val arr = JSONArray()
        next.forEach {
            arr.put(JSONObject().put("q", it.query).put("c", it.count).put("ts", it.lastUsed))
        }
        prefs.edit().putString("search_cache_json", arr.toString()).apply()
    }
}
