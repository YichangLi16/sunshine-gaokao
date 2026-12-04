package cn.liaoning.gaokao.config;

import cn.liaoning.gaokao.Main;
import java.io.OutputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.DigestInputStream;
import java.security.MessageDigest;
import java.util.HexFormat;

/** Snapshot of the executable containing Main at process startup. */
public record ServerArtifact(String sha256) {
    public static ServerArtifact running() throws Exception {
        var source = Main.class.getProtectionDomain().getCodeSource();
        if (source != null && "file".equals(source.getLocation().getProtocol())) {
            var file = Path.of(source.getLocation().toURI());
            if (Files.isRegularFile(file)) {
                var digest = MessageDigest.getInstance("SHA-256");
                try (var input = new DigestInputStream(Files.newInputStream(file), digest)) {
                    input.transferTo(OutputStream.nullOutputStream());
                }
                return new ServerArtifact(HexFormat.of().formatHex(digest.digest()));
            }
        }
        if ("production".equals(System.getenv("GK_MODE")))
            throw new IllegalStateException("Production requires the packaged executable JAR");
        return new ServerArtifact(null); // Development builds may run from a classes directory.
    }
}
