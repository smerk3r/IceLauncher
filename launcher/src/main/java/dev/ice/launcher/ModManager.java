package dev.ice.launcher;

import java.io.IOException;
import java.nio.file.*;
import java.util.*;
import java.util.stream.Stream;

public final class ModManager {
    public record ModFile(Path path, String name, String fileName, boolean enabled) {}
    private final Path directory;
    public ModManager(Path directory) { this.directory = directory; }
    public List<ModFile> list() throws IOException {
        Files.createDirectories(directory);
        try (Stream<Path> paths = Files.list(directory)) {
            return paths.filter(Files::isRegularFile)
                .filter(p -> p.toString().endsWith(".jar") || p.toString().endsWith(".jar.disabled"))
                .sorted().map(p -> {
                    String file = p.getFileName().toString();
                    boolean enabled = file.endsWith(".jar");
                    String clean = enabled ? file.substring(0, file.length()-4) : file.substring(0, file.length()-13);
                    return new ModFile(p, clean, file, enabled);
                }).toList();
        }
    }
    public void setEnabled(ModFile mod, boolean enabled) throws IOException {
        String target = enabled ? mod.fileName().replaceFirst("\\.jar\\.disabled$", ".jar") : mod.fileName().replaceFirst("\\.jar$", ".jar.disabled");
        Files.move(mod.path(), directory.resolve(target), StandardCopyOption.REPLACE_EXISTING);
    }
    public void delete(ModFile mod) throws IOException { Files.deleteIfExists(mod.path()); }
}
