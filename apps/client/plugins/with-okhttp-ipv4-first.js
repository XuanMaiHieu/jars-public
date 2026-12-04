// Expo config plugin: IPv4-first DNS + 10 s connect timeout for React Native's OkHttp.
// Why: on a Wi-Fi whose IPv6 is broken (link-local only, no global address) the
// AAAA address is tried first and React Native's default connect timeout is
// infinite, so every HTTPS `fetch` (Google token / Sheets sync) hangs.
const { withMainApplication } = require("expo/config-plugins");

const MARK = "JarsIpv4FirstDns";

const CLASS = `
/** Jars: IPv4 before IPv6 (see plugins/with-okhttp-ipv4-first.js). */
object ${MARK} : okhttp3.Dns {
  override fun lookup(hostname: String): List<java.net.InetAddress> =
    okhttp3.Dns.SYSTEM.lookup(hostname).sortedBy { it is java.net.Inet6Address }
}
`;

const INIT = `    com.facebook.react.modules.network.OkHttpClientProvider.setOkHttpClientFactory(
      com.facebook.react.modules.network.OkHttpClientFactory {
        com.facebook.react.modules.network.OkHttpClientProvider.createClientBuilder()
          .dns(${MARK})
          .connectTimeout(10, java.util.concurrent.TimeUnit.SECONDS)
          .build()
      }
    )
`;

module.exports = function withOkhttpIpv4First(config) {
  return withMainApplication(config, (cfg) => {
    let src = cfg.modResults.contents;
    if (!src.includes(MARK)) {
      src = src.replace(
        "    loadReactNative(this)\n",
        `${INIT}    loadReactNative(this)\n`,
      );
      src += CLASS;
    }
    cfg.modResults.contents = src;
    return cfg;
  });
};
