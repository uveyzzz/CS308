package com.cs308.store.order;

import java.io.ByteArrayOutputStream;
import java.math.BigDecimal;
import java.time.format.DateTimeFormatter;

import org.springframework.stereotype.Component;

import com.lowagie.text.Document;
import com.lowagie.text.DocumentException;
import com.lowagie.text.Element;
import com.lowagie.text.Font;
import com.lowagie.text.PageSize;
import com.lowagie.text.Paragraph;
import com.lowagie.text.Phrase;
import com.lowagie.text.pdf.BaseFont;
import com.lowagie.text.pdf.PdfPCell;
import com.lowagie.text.pdf.PdfPTable;
import com.lowagie.text.pdf.PdfWriter;

/**
 * Draws an invoice as a one-page A4 PDF with OpenPDF (requirement 4, SCRUM-36). It only lays out
 * what InvoiceResponse already holds, so the PDF and the JSON always show the same numbers. A return
 * invoice (SCRUM-76) has the same layout; only the words say that the money went back.
 */
@Component
public class InvoicePdfRenderer {

    private static final DateTimeFormatter DATE = DateTimeFormatter.ofPattern("dd.MM.yyyy HH:mm")
            .withZone(InvoiceNumbers.STORE_ZONE);

    private final Font title;
    private final Font bold;
    private final Font normal;

    public InvoicePdfRenderer() {
        // Helvetica with the Turkish code page, so names like "Şule Güçlü" print correctly.
        BaseFont helvetica = createFont(BaseFont.HELVETICA);
        BaseFont helveticaBold = createFont(BaseFont.HELVETICA_BOLD);
        this.title = new Font(helveticaBold, 18);
        this.bold = new Font(helveticaBold, 10);
        this.normal = new Font(helvetica, 10);
    }

    public byte[] render(InvoiceResponse invoice) {
        boolean isReturn = invoice.type() == InvoiceType.RETURN;
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        Document document = new Document(PageSize.A4, 48, 48, 48, 48);
        try {
            PdfWriter.getInstance(document, out);
            document.open();

            document.add(new Paragraph("CS308 Store", title));
            document.add(new Paragraph((isReturn ? "Return invoice " : "Invoice ") + invoice.invoiceNumber(), bold));
            document.add(new Paragraph("Date: " + DATE.format(invoice.issuedAt()), normal));
            document.add(new Paragraph("Order: #" + invoice.orderId(), normal));
            document.add(new Paragraph(" ", normal));

            document.add(new Paragraph("Customer: " + invoice.customerName() + " (" + invoice.customerEmail() + ")", normal));
            if (invoice.customerTaxId() != null) {
                document.add(new Paragraph("Tax ID: " + invoice.customerTaxId(), normal));
            }
            document.add(new Paragraph("Billing address: " + invoice.billingAddress(), normal));
            document.add(new Paragraph("Shipping address: " + invoice.shippingAddress(), normal));
            document.add(new Paragraph((isReturn ? "Refunded to card ending in " : "Paid with card ending in ")
                    + invoice.cardLast4(), normal));
            document.add(new Paragraph(" ", normal));

            document.add(linesTable(invoice));

            Paragraph total = new Paragraph((isReturn ? "Total refund: " : "Total: ") + money(invoice.totalAmount()), title);
            total.setAlignment(Element.ALIGN_RIGHT);
            total.setSpacingBefore(12);
            document.add(total);
        } catch (DocumentException e) {
            throw new IllegalStateException("Could not create the invoice PDF", e);
        } finally {
            document.close();
        }
        return out.toByteArray();
    }

    private PdfPTable linesTable(InvoiceResponse invoice) throws DocumentException {
        PdfPTable table = new PdfPTable(new float[] { 5, 2, 1, 2, 2 });
        table.setWidthPercentage(100);
        for (String heading : new String[] { "Product", "Variant", "Qty", "Unit price", "Line total" }) {
            table.addCell(cell(heading, bold, Element.ALIGN_LEFT));
        }
        for (InvoiceResponse.Line line : invoice.lines()) {
            table.addCell(cell(line.productName(), normal, Element.ALIGN_LEFT));
            table.addCell(cell(line.variantLabel(), normal, Element.ALIGN_LEFT));
            table.addCell(cell(String.valueOf(line.quantity()), normal, Element.ALIGN_RIGHT));
            table.addCell(cell(money(line.unitPrice()), normal, Element.ALIGN_RIGHT));
            table.addCell(cell(money(line.lineTotal()), normal, Element.ALIGN_RIGHT));
        }
        return table;
    }

    private static PdfPCell cell(String text, Font font, int alignment) {
        PdfPCell cell = new PdfPCell(new Phrase(text, font));
        cell.setHorizontalAlignment(alignment);
        cell.setPadding(5);
        return cell;
    }

    /** For example 1234.5 becomes "1234.50 TL". */
    static String money(BigDecimal amount) {
        return amount.setScale(2, java.math.RoundingMode.HALF_UP).toPlainString() + " TL";
    }

    private static BaseFont createFont(String name) {
        try {
            return BaseFont.createFont(name, "Cp1254", BaseFont.NOT_EMBEDDED);
        } catch (Exception e) {
            throw new IllegalStateException("Could not load the PDF font " + name, e);
        }
    }
}
