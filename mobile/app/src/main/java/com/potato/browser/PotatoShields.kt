package com.potato.browser

import android.net.Uri
import android.webkit.WebResourceResponse
import java.io.ByteArrayInputStream

object PotatoShields {
    private val AD_HOSTS = hashSetOf(
        "doubleclick.net", "googlesyndication.com", "googleadservices.com", "adservice.google.com",
        "imasdk.googleapis.com", "amazon-adsystem.com", "taboola.com", "outbrain.com", "mgid.com",
        "revcontent.com", "popads.net", "popcash.net", "propellerads.com", "monetag.com",
        "adsterra.com", "highperformanceformat.com", "effectivegatecpm.com", "profitablecpmrate.com",
        "exoclick.com", "realsrv.com", "juicyads.com", "trafficjunky.net", "hilltopads.net",
        "clickadu.com", "admaven.com", "criteo.com", "criteo.net", "pubmatic.com",
        "rubiconproject.com", "openx.net", "adnxs.com", "adsrvr.org", "3lift.com",
        "sharethrough.com", "teads.tv", "mediavine.com", "adthrive.com", "raptive.com",
        "cafemedia.com", "ezoic.net", "ezodn.com", "yieldmo.com", "kargo.com", "nativo.com",
        "gumgum.com", "33across.com", "indexww.com", "casalemedia.com", "lijit.com",
        "bidswitch.net", "smartadserver.com", "adform.net", "media.net", "connatix.com",
        "primis.tech", "spotxchange.com", "springserve.com", "aniview.com",
        "scorecardresearch.com", "quantserve.com", "moatads.com", "adsafeprotected.com",
        "doubleverify.com", "ads-twitter.com", "analytics.tiktok.com", "zedo.com",
        "acscdn.com", "a-ads.com", "coinzilla.com", "bitmedia.io", "adroll.com",
        "buysellads.com", "carbonads.com", "carbonads.net", "hotjar.com", "clarity.ms",
        "fullstory.com", "pubfuture.com", "adpushup.com", "setupad.com", "vidazoo.com",
        "google-analytics.com", "googletagmanager.com", "googletagservices.com",
        "pagead2.googlesyndication.com", "connect.facebook.net", "bat.bing.com"
    )

    private val TRACKING_PARAMS = hashSetOf(
        "utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "utm_id",
        "fbclid", "gclid", "dclid", "msclkid", "mc_eid", "igshid", "twclid", "yclid"
    )

    private val AD_PATH_REGEX = Regex(
        """/(pagead|gampad|pcs/click|ads/vast|vast\.xml|vpaid|prebid|popunder)\b|adsbygoogle\.js|gpt\.js|pubads_impl|show_ads\.js""",
        RegexOption.IGNORE_CASE
    )

    fun extractDomain(rawUrl: String?): String {
        if (rawUrl.isNullOrBlank()) return ""
        return try {
            (Uri.parse(rawUrl).host ?: "").lowercase().removePrefix("www.")
        } catch (_: Exception) {
            ""
        }
    }

    fun isAdHost(hostname: String): Boolean {
        val h = hostname.lowercase().trimEnd('.')
        if (h in AD_HOSTS || h.startsWith("adservice.google.")) return true
        val parts = h.split('.')
        for (i in 1 until parts.size - 1) {
            if (parts.subList(i, parts.size).joinToString(".") in AD_HOSTS) return true
        }
        return false
    }

    fun shouldBlockRequest(reqUrl: String?, pageUrl: String?): Boolean {
        if (reqUrl.isNullOrBlank()) return false
        val lower = reqUrl.lowercase()
        if (lower.contains("youtube.com/api/stats/ads") ||
            lower.contains("youtube.com/pagead/") ||
            lower.contains("youtube.com/ptracking") ||
            lower.contains("youtube.com/get_midroll_info")
        ) return true

        val pageHost = extractDomain(pageUrl)
        if ((pageHost.endsWith("youtube.com") || pageHost == "youtu.be") &&
            lower.contains("googlevideo.com/videoplayback") &&
            Regex("""[?&](oad|adformat)=""").containsMatchIn(lower)
        ) return true

        return try {
            val uri = Uri.parse(reqUrl)
            val host = (uri.host ?: "").lowercase()
            if (isAdHost(host)) return true
            val path = (uri.path ?: "") + (uri.query ?: "")
            AD_PATH_REGEX.containsMatchIn(path) && host != pageHost && !host.endsWith(".$pageHost")
        } catch (_: Exception) {
            false
        }
    }

    fun isPopupAdUrl(url: String?): Boolean {
        if (url.isNullOrBlank() || url == "about:blank" || url.startsWith("javascript:")) return true
        val host = extractDomain(url)
        return isAdHost(host) || Regex("""(/afu\.php|/popunder|/redirect/ad|smartlink)""", RegexOption.IGNORE_CASE).containsMatchIn(url)
    }

    fun cleanNavigationUrl(rawUrl: String, httpsOnly: Boolean): String {
        return try {
            val uri = Uri.parse(rawUrl)
            var builder = uri.buildUpon()
            val scheme = (uri.scheme ?: "").lowercase()
            val host = (uri.host ?: "").lowercase()
            if (httpsOnly && scheme == "http" && host !in setOf("localhost", "127.0.0.1") && !host.startsWith("192.168.")) {
                builder = builder.scheme("https")
            }
            if (!uri.queryParameterNames.isNullOrEmpty()) {
                builder.clearQuery()
                for (name in uri.queryParameterNames) {
                    if (name.lowercase() !in TRACKING_PARAMS) {
                        for (v in uri.getQueryParameters(name)) {
                            builder.appendQueryParameter(name, v)
                        }
                    }
                }
            }
            builder.build().toString()
        } catch (_: Exception) {
            rawUrl
        }
    }

    fun emptyBlockedResponse(): WebResourceResponse =
        WebResourceResponse("text/plain", "utf-8", ByteArrayInputStream(ByteArray(0)))

    const val COSMETIC_AND_YOUTUBE_JS = """
        (function(){
          try {
            if (!document.getElementById('potato-shield-css')) {
              const s = document.createElement('style');
              s.id = 'potato-shield-css';
              s.textContent = `
                ins.adsbygoogle,[id^="google_ads_iframe"],[id^="div-gpt-ad"],
                [data-google-query-id],[data-ad-slot],[id^="taboola-"],.trc_rbox_outer,
                .OUTBRAIN,.mgbox,amp-ad,amp-embed,amp-sticky-ad,[aria-label="Advertisement"],
                iframe[src*="doubleclick.net"],iframe[src*="googlesyndication.com"],
                iframe[src*="adnxs.com"],iframe[src*="adsterra"],
                #masthead-ad,#player-ads,.video-ads,.ytp-ad-module,.ytp-ad-overlay-container,
                ytd-ad-slot-renderer,ytd-in-feed-ad-layout-renderer,ytd-banner-promo-renderer,
                ytd-promoted-sparkles-web-renderer,ytd-display-ad-renderer,ytm-promoted-sparkles-web-renderer {
                  display: none !important; height: 0 !important; visibility: hidden !important;
                }`;
              (document.head || document.documentElement).appendChild(s);
            }
            if (!window.__potatoMobShield && (location.hostname || '').includes('youtube.com')) {
              window.__potatoMobShield = true;
              setInterval(function(){
                try {
                  ['.ytp-skip-ad-button','.ytp-ad-skip-button','.ytp-ad-skip-button-modern'].forEach(function(sel){
                    var b = document.querySelector(sel); if (b) b.click();
                  });
                  var p = document.getElementById('movie_player');
                  if (p && (p.classList.contains('ad-showing') || p.classList.contains('ad-interrupting'))) {
                    var v = p.querySelector('video');
                    if (v && isFinite(v.duration) && v.duration > 0) { v.muted = true; v.currentTime = v.duration; }
                  }
                } catch(_e){}
              }, 700);
            }
          } catch(_e){}
        })();
    """

    const val READER_MODE_JS = """
        (function(){
          if (document.getElementById('potato-reader-overlay')) {
            document.getElementById('potato-reader-overlay').remove();
            return 'OFF';
          }
          var art = document.querySelector('article, main, [role="main"]') || document.body;
          var paras = Array.from(art.querySelectorAll('h1,h2,h3,p,li,blockquote')).map(function(el){
            return el.innerText.trim();
          }).filter(function(t){ return t.length > 20; });
          var box = document.createElement('div');
          box.id = 'potato-reader-overlay';
          box.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:#F4EFE4;color:#1A1512;overflow-y:auto;padding:24px 20px 64px;font:17px/1.65 Georgia,serif;';
          var closeBtn = document.createElement('button');
          closeBtn.textContent = 'Close Reader ✕';
          closeBtn.style.cssText = 'position:sticky;top:0;float:right;background:#E04819;color:#fff;border:none;border-radius:999px;padding:8px 14px;font:600 13px sans-serif;';
          closeBtn.onclick = function(){ box.remove(); };
          box.appendChild(closeBtn);
          var h1 = document.createElement('h1');
          h1.textContent = document.title;
          h1.style.cssText = 'font:700 24px/1.3 sans-serif;margin:0 0 18px;clear:both;';
          box.appendChild(h1);
          paras.forEach(function(t){
            var p = document.createElement('p');
            p.textContent = t;
            p.style.margin = '0 0 14px';
            box.appendChild(p);
          });
          document.body.appendChild(box);
          return 'ON';
        })();
    """
}
