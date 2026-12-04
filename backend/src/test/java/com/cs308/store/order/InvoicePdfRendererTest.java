package com.cs308.store.order;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

import org.junit.jupiter.api.Test;

import com.lowagie.text.pdf.PdfReader;
import com.lowagie.text.pdf.parser.PdfTextExtractor;

class InvoicePdfRendererTest {

    private static final InvoiceResponse INVOICE = new InvoiceResponse(1L, "INV-2026-000042",
            Instant.parse("2026-12-04T13:05:00Z"), 42L, "Ali Veli", "ali@test.com", "Kadikoy, Istanbul",
            "Tuzla, Istanbul", "1111",
            List.of(new InvoiceResponse.Line("Basic Tee", "M / Black", 2, new BigDecimal("79.90"), new BigDecimal("159.80")),
                    new InvoiceResponse.Line("Hoodie", "L / Grey", 1, new BigDecimal("120.00"), new BigDecimal("120.00"))),
            new BigDecimal("279.80"));

    private final InvoicePdfRenderer renderer = new InvoicePdfRenderer();

    private static String text(byte[] pdf) throws Exception {
        PdfReader reader = new PdfReader(pdf);
        try {
            return new PdfTextExtractor(reader).getTextFromPage(1);
        } finally {
            reader.close();
        }
    }

    @Test
    void outputIsAPdfFile() {
        byte[] pdf = renderer.render(INVOICE);

        assertThat(new String(pdf, 0, 5)).isEqualTo("%PDF-");
    }

    @Test
    void pdfShowsTheInvoiceNumberCustomerAndTotal() throws Exception {
        String text = text(renderer.render(INVOICE));

        assertThat(text).contains("INV-2026-000042", "Ali Veli", "Tuzla, Istanbul", "279.80 TL");
    }

    @Test
    void pdfShowsEveryLine() throws Exception {
        String text = text(renderer.render(INVOICE));

        assertThat(text).contains("Basic Tee", "159.80 TL", "Hoodie", "120.00 TL");
    }

    @Test
    void pdfShowsOnlyTheLastFourCardDigits() throws Exception {
        String text = text(renderer.render(INVOICE));

        assertThat(text).contains("ending in 1111");
    }

    @Test
    void moneyAlwaysHasTwoDecimals() {
        assertThat(InvoicePdfRenderer.money(new BigDecimal("1234.5"))).isEqualTo("1234.50 TL");
    }
}
