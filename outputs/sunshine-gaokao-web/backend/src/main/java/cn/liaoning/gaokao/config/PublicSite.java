package cn.liaoning.gaokao.config;

import java.net.URI;
import java.util.Locale;
import java.util.Set;

/** Fixed browser origin for a loopback-bound service behind a local TLS reverse proxy. */
public record PublicSite(URI origin) {
 public static PublicSite fromEnvironment() {
  return parse(System.getenv("GK_MODE"), System.getenv("GK_PUBLIC_ORIGIN"));
 }

 public static PublicSite parse(String mode, String value) {
  if (mode == null || mode.isBlank() || "local".equals(mode)) return new PublicSite(null);
  if (!"production".equals(mode)) throw new IllegalArgumentException("GK_MODE must be local or production");
  URI uri = URI.create(value == null ? "" : value);
  if (!"https".equals(uri.getScheme()) || uri.getHost() == null || uri.getUserInfo() != null ||
      uri.getQuery() != null || uri.getFragment() != null || !Set.of("", "/").contains(uri.getPath()) ||
      uri.getPort() == 0 || uri.getPort() > 65535)
   throw new IllegalArgumentException("Set GK_PUBLIC_ORIGIN to the public HTTPS origin");
  String host = uri.getHost().toLowerCase(Locale.ROOT);
  return new PublicSite(URI.create("https://" + host + (uri.getPort() < 0 || uri.getPort() == 443 ? "" : ":" + uri.getPort())));
 }

 public boolean accepts(String browserOrigin, String scheme, String host, int port) {
  if (browserOrigin == null) return true; // Native clients still require the session CSRF token.
  if (origin != null) return origin.toString().equals(browserOrigin);
  boolean standard = ("http".equals(scheme) && port == 80) || ("https".equals(scheme) && port == 443);
  return browserOrigin.equals(scheme + "://" + host + (standard ? "" : ":" + port)) ||
      browserOrigin.equals("http://localhost:5175") || browserOrigin.equals("http://127.0.0.1:5175");
 }
}
