package com.potato.browser

import android.net.Uri
import kotlin.math.*

data class InstantResult(val label: String, val copyValue: String)

object OmnibarEngine {
    private val BANGS = mapOf(
        "!gh" to ("GitHub" to "https://github.com/search?q="),
        "!yt" to ("YouTube" to "https://www.youtube.com/results?search_query="),
        "!w" to ("Wikipedia" to "https://en.wikipedia.org/w/index.php?search="),
        "!mdn" to ("MDN" to "https://developer.mozilla.org/en-US/search?q="),
        "!r" to ("Reddit" to "https://www.reddit.com/search/?q="),
        "!hn" to ("Hacker News" to "https://hn.algolia.com/?q="),
        "!npm" to ("npm" to "https://www.npmjs.com/search?q="),
        "!so" to ("Stack Overflow" to "https://stackoverflow.com/search?q="),
        "!g" to ("Google" to "https://www.google.com/search?q="),
        "!ddg" to ("DuckDuckGo" to "https://duckduckgo.com/?q="),
        "!br" to ("Brave Search" to "https://search.brave.com/search?q=")
    )

    fun resolveBang(input: String): String? {
        val t = input.trim()
        if (!t.startsWith("!")) return null
        val parts = t.split(Regex("\\s+"), limit = 2)
        val bang = BANGS[parts[0].lowercase()] ?: return null
        val q = parts.getOrNull(1)?.trim().orEmpty()
        return if (q.isEmpty()) bang.second.substringBefore("search").substringBefore("w/").substringBefore("results")
        else bang.second + Uri.encode(q)
    }

    fun isSearchQuery(input: String): Boolean {
        val t = input.trim()
        if (t.isEmpty() || resolveBang(t) != null || evaluateInstant(t) != null) return false
        if (t.startsWith("http://", true) || t.startsWith("https://", true) || t.startsWith("about:", true)) return false
        if (!t.contains(" ") && Regex("""^[a-z0-9-]+(\.[a-z0-9-]+)+([/:?#].*)?$""", RegexOption.IGNORE_CASE).matches(t)) return false
        return true
    }

    fun normalizeUrlOrSearch(input: String, engine: String): String {
        val t = input.trim()
        if (t.isEmpty()) return "about:newtab"
        resolveBang(t)?.let { return it }
        if (t.startsWith("http://", true) || t.startsWith("https://", true)) return t
        if (!t.contains(" ") && Regex("""^(localhost|127\.0\.0\.1)(:\d+)?(/.*)?$""", RegexOption.IGNORE_CASE).matches(t)) {
            return "http://$t"
        }
        if (!t.contains(" ") && Regex("""^[a-z0-9-]+(\.[a-z0-9-]+)+([/:?#].*)?$""", RegexOption.IGNORE_CASE).matches(t)) {
            return "https://$t"
        }
        val enc = Uri.encode(t)
        return when (engine) {
            "brave" -> "https://search.brave.com/search?q=$enc"
            "duckduckgo" -> "https://duckduckgo.com/?q=$enc"
            else -> "https://www.google.com/search?q=$enc"
        }
    }

    fun evaluateInstant(raw: String): InstantResult? {
        val q = raw.trim()
        if (q.isEmpty() || q.length > 80) return null
        if (Regex("""^0x[0-9a-f]+$""", RegexOption.IGNORE_CASE).matches(q)) {
            val v = q.drop(2).toLongOrNull(16) ?: return null
            return InstantResult("= $v (Base10)", v.toString())
        }
        val unit = Regex("""^(-?\d+(?:\.\d+)?)\s*(km|mi|c|f|kg|lb|px|rem)\s+(?:to|in)\s+(km|mi|c|f|kg|lb|px|rem)$""", RegexOption.IGNORE_CASE).find(q)
        if (unit != null) {
            val v = unit.groupValues[1].toDoubleOrNull() ?: return null
            val from = unit.groupValues[2].lowercase()
            val to = unit.groupValues[3].lowercase()
            val out = when (from to to) {
                "km" to "mi" -> v * 0.621371
                "mi" to "km" -> v * 1.609344
                "c" to "f" -> v * 9.0 / 5.0 + 32.0
                "f" to "c" -> (v - 32.0) * 5.0 / 9.0
                "kg" to "lb" -> v * 2.204623
                "lb" to "kg" -> v * 0.453592
                "px" to "rem" -> v / 16.0
                "rem" to "px" -> v * 16.0
                else -> return null
            }
            val s = formatDouble(out)
            return InstantResult("$v $from = $s $to", "$s $to")
        }
        val math = evalSafeMath(q) ?: return null
        val s = formatDouble(math)
        return if (s != q) InstantResult("= $s (tap to copy)", s) else null
    }

    private fun formatDouble(d: Double): String {
        if (!d.isFinite()) return ""
        val r = round(d)
        return if (abs(d - r) < 1e-9) r.toLong().toString() else "%.6f".format(d).trimEnd('0').trimEnd('.')
    }

    private fun evalSafeMath(expr: String): Double? {
        if (!Regex("""[+\-*/%^]|sqrt\(""", RegexOption.IGNORE_CASE).containsMatchIn(expr)) return null
        val s = expr.replace(" ", "")
        var pos = 0
        fun peek() = if (pos < s.length) s[pos] else '\u0000'
        fun eat(ch: Char): Boolean {
            if (peek() == ch) { pos++; return true }
            return false
        }

        fun parseExpr(): Double {
            var parseTermVal: Double
            fun parseFactor(): Double {
                if (eat('+')) return parseFactor()
                if (eat('-')) return -parseFactor()
                val start = pos
                var x: Double
                if (eat('(')) {
                    x = parseExpr()
                    if (!eat(')')) throw IllegalArgumentException("Missing )")
                } else if (peek() in '0'..'9' || peek() == '.') {
                    while (peek() in '0'..'9' || peek() == '.') pos++
                    x = s.substring(start, pos).toDouble()
                } else if (peek() in 'a'..'z' || peek() in 'A'..'Z') {
                    while (peek().isLetter()) pos++
                    val fn = s.substring(start, pos).lowercase()
                    if (fn == "pi") x = PI
                    else {
                        if (!eat('(')) throw IllegalArgumentException("Expected (")
                        val arg = parseExpr()
                        if (!eat(')')) throw IllegalArgumentException("Missing )")
                        x = when (fn) {
                            "sqrt" -> sqrt(arg)
                            "abs" -> abs(arg)
                            "sin" -> sin(arg)
                            "cos" -> cos(arg)
                            else -> throw IllegalArgumentException("Unknown fn")
                        }
                    }
                } else throw IllegalArgumentException("Unexpected char")
                if (eat('^')) x = x.pow(parseFactor())
                return x
            }
            fun parseTerm(): Double {
                var x = parseFactor()
                while (true) {
                    x = when {
                        eat('*') -> x * parseFactor()
                        eat('/') -> x / parseFactor()
                        eat('%') -> x % parseFactor()
                        else -> return x
                    }
                }
            }
            parseTermVal = parseTerm()
            while (true) {
                parseTermVal = when {
                    eat('+') -> parseTermVal + parseTerm()
                    eat('-') -> parseTermVal - parseTerm()
                    else -> return parseTermVal
                }
            }
        }
        return try {
            val res = parseExpr()
            if (pos == s.length && res.isFinite()) res else null
        } catch (_: Exception) {
            null
        }
    }
}
