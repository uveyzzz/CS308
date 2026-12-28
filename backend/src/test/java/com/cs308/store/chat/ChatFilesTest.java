package com.cs308.store.chat;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.nio.charset.StandardCharsets;
import java.util.Arrays;

import org.junit.jupiter.api.Test;

import com.cs308.store.common.FieldValidationException;

/** SCRUM-75: which files the chat accepts, decided from their first bytes. */
class ChatFilesTest {

    static byte[] bytes(int... values) {
        byte[] out = new byte[values.length];
        for (int i = 0; i < values.length; i++) {
            out[i] = (byte) values[i];
        }
        return out;
    }

    static byte[] ascii(String text) {
        return text.getBytes(StandardCharsets.US_ASCII);
    }

    static byte[] padded(byte[] start, int size) {
        return Arrays.copyOf(start, size);
    }

    static final byte[] PDF = ascii("%PDF-1.7\n...");
    static final byte[] PNG = bytes(0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A, 0, 0);
    static final byte[] JPEG = bytes(0xFF, 0xD8, 0xFF, 0xE0, 0, 0);
    static final byte[] MP4 = padded(ascii("\0\0\0\u0018ftypisom"), 16);

    @Test
    void pdfsImagesAndVideosAreRecognisedByTheirContent() {
        assertThat(ChatFiles.check(PDF).contentType()).isEqualTo("application/pdf");
        assertThat(ChatFiles.check(JPEG).contentType()).isEqualTo("image/jpeg");
        assertThat(ChatFiles.check(PNG).contentType()).isEqualTo("image/png");
        assertThat(ChatFiles.check(ascii("GIF89a....")).contentType()).isEqualTo("image/gif");
        assertThat(ChatFiles.check(ascii("RIFF\0\0\0\0WEBPVP8 ")).contentType()).isEqualTo("image/webp");
        assertThat(ChatFiles.check(MP4).contentType()).isEqualTo("video/mp4");
        assertThat(ChatFiles.check(padded(ascii("\0\0\0\u0014ftypqt  "), 16)).contentType()).isEqualTo("video/quicktime");
        assertThat(ChatFiles.check(bytes(0x1A, 0x45, 0xDF, 0xA3, 0, 0)).contentType()).isEqualTo("video/webm");
    }

    @Test
    void anythingElseIsRefusedWhateverItIsCalled() {
        for (byte[] other : new byte[][] { ascii("<html><script>alert(1)</script>"), ascii("MZ\u0090\0 exe"),
                ascii("PK\u0003\u0004 zip"), ascii("plain text"), ascii("<svg xmlns=") }) {
            assertThatThrownBy(() -> ChatFiles.check(other))
                    .isInstanceOf(FieldValidationException.class)
                    .hasMessage("Only PDFs, images (JPEG, PNG, GIF, WebP) and videos (MP4, MOV, WebM) can be sent")
                    .extracting("field").isEqualTo("file");
        }
    }

    @Test
    void eachKindHasItsOwnSizeLimit() {
        assertThat(ChatFiles.check(padded(PNG, (int) ChatFiles.MAX_IMAGE)).label()).isEqualTo("image");
        assertThatThrownBy(() -> ChatFiles.check(padded(PNG, (int) ChatFiles.MAX_IMAGE + 1)))
                .hasMessage("This image is too large: 5 MB at most");
        assertThatThrownBy(() -> ChatFiles.check(padded(PDF, (int) ChatFiles.MAX_PDF + 1)))
                .hasMessage("This PDF is too large: 10 MB at most");
        assertThat(ChatFiles.check(padded(MP4, (int) ChatFiles.MAX_VIDEO)).label()).isEqualTo("video");
        assertThatThrownBy(() -> ChatFiles.check(padded(MP4, (int) ChatFiles.MAX_VIDEO + 1)))
                .hasMessage("This video is too large: 25 MB at most");
    }

    @Test
    void anEmptyFileIsRefused() {
        assertThatThrownBy(() -> ChatFiles.check(new byte[0])).hasMessage("Choose a file to send");
        assertThatThrownBy(() -> ChatFiles.check(null)).hasMessage("Choose a file to send");
    }

    @Test
    void fileNamesLoseFoldersControlCharactersAndQuotes() {
        assertThat(ChatFiles.safeName("C:\\Users\\ayse\\receipt.pdf")).isEqualTo("receipt.pdf");
        assertThat(ChatFiles.safeName("../../etc/photo.png")).isEqualTo("photo.png");
        assertThat(ChatFiles.safeName("bad\r\nname\".png")).isEqualTo("badname.png");
        assertThat(ChatFiles.safeName("  ")).isEqualTo("file");
        assertThat(ChatFiles.safeName(null)).isEqualTo("file");
        assertThat(ChatFiles.safeName("a".repeat(300) + ".pdf")).hasSize(255).endsWith(".pdf");
    }
}
