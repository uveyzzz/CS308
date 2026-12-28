package com.cs308.store.chat;

import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.Optional;

import com.cs308.store.common.FieldValidationException;

/**
 * Which files the chat accepts (requirement 13, SCRUM-75): PDFs, images and videos, each with its
 * own size limit. The type is read from the file's first bytes, so a renamed .exe or an HTML page
 * called photo.png is refused whatever the upload claims to be.
 */
public final class ChatFiles {

    public static final long MB = 1024 * 1024;
    public static final long MAX_IMAGE = 5 * MB;
    public static final long MAX_PDF = 10 * MB;
    public static final long MAX_VIDEO = 25 * MB;

    /** What was found in a file: its real type and the largest size allowed for it. */
    public record Kind(String contentType, String label, long maxBytes) {
    }

    private ChatFiles() {
    }

    /**
     * The checked file, or a 400 on the "file" field with a message the user can act on.
     *
     * @return the type to store and send back
     */
    public static Kind check(byte[] data) {
        if (data == null || data.length == 0) {
            throw new FieldValidationException("file", "Choose a file to send");
        }
        Kind kind = detect(data).orElseThrow(() -> new FieldValidationException("file",
                "Only PDFs, images (JPEG, PNG, GIF, WebP) and videos (MP4, MOV, WebM) can be sent"));
        if (data.length > kind.maxBytes()) {
            throw new FieldValidationException("file", "This " + kind.label() + " is too large: "
                    + (kind.maxBytes() / MB) + " MB at most");
        }
        return kind;
    }

    static Optional<Kind> detect(byte[] d) {
        if (startsWith(d, 0, "%PDF-")) {
            return Optional.of(new Kind("application/pdf", "PDF", MAX_PDF));
        }
        if (startsWith(d, 0, 0xFF, 0xD8, 0xFF)) {
            return image("image/jpeg");
        }
        if (startsWith(d, 0, 0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A)) {
            return image("image/png");
        }
        if (startsWith(d, 0, "GIF87a") || startsWith(d, 0, "GIF89a")) {
            return image("image/gif");
        }
        if (startsWith(d, 0, "RIFF") && startsWith(d, 8, "WEBP")) {
            return image("image/webp");
        }
        if (startsWith(d, 4, "ftyp")) {
            return video(startsWith(d, 8, "qt  ") ? "video/quicktime" : "video/mp4");
        }
        if (startsWith(d, 0, 0x1A, 0x45, 0xDF, 0xA3)) {
            return video("video/webm");
        }
        return Optional.empty();
    }

    /**
     * A file name that is safe to store and to send back in a header: no folders, no control
     * characters, at most 255 characters.
     */
    public static String safeName(String original) {
        String name = original == null ? "" : original;
        name = name.substring(Math.max(name.lastIndexOf('/'), name.lastIndexOf('\\')) + 1);
        name = name.replaceAll("[\\p{Cntrl}\"]", "").trim();
        if (name.isEmpty()) {
            name = "file";
        }
        return name.length() > 255 ? name.substring(name.length() - 255) : name;
    }

    private static Optional<Kind> image(String type) {
        return Optional.of(new Kind(type, "image", MAX_IMAGE));
    }

    private static Optional<Kind> video(String type) {
        return Optional.of(new Kind(type, "video", MAX_VIDEO));
    }

    private static boolean startsWith(byte[] data, int offset, String ascii) {
        byte[] expected = ascii.getBytes(StandardCharsets.US_ASCII);
        return data.length >= offset + expected.length
                && Arrays.equals(data, offset, offset + expected.length, expected, 0, expected.length);
    }

    private static boolean startsWith(byte[] data, int offset, int... expected) {
        if (data.length < offset + expected.length) {
            return false;
        }
        for (int i = 0; i < expected.length; i++) {
            if ((data[offset + i] & 0xFF) != expected[i]) {
                return false;
            }
        }
        return true;
    }
}
