package com.cs308.store.catalog;

import java.net.URI;
import java.net.URISyntaxException;
import java.util.Locale;
import java.util.regex.Pattern;

import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;

/**
 * Checks {@link ImageAddress} (SCRUM-78). The address is shown to every customer as an image, so
 * only two shapes are let through, and everything else is refused (an allow-list, not a block-list):
 * <ul>
 * <li>https://host/... : encrypted, and no javascript:, data:, file: or plain http: address</li>
 * <li>/images/products/name.jpg : a file in our own folder, letters, digits, dot, dash and _ only</li>
 * </ul>
 * Spaces and ".." (also written as %2e%2e) are refused in both, so an address cannot climb out of a
 * folder.
 */
public class ImageAddressValidator implements ConstraintValidator<ImageAddress, String> {

    /** Our own product image folder. */
    static final String OWN_FOLDER = "/images/products/";

    /** One or more folder or file names after OWN_FOLDER, e.g. "summer/linen-shirt.jpg". */
    private static final Pattern OWN_FILE = Pattern.compile("[A-Za-z0-9._-]+(/[A-Za-z0-9._-]+)*");

    @Override
    public boolean isValid(String value, ConstraintValidatorContext context) {
        if (value == null || value.isBlank()) {
            return true;
        }
        String address = value.strip();
        if (hasWhitespace(address) || climbsUp(address) || address.indexOf('\\') >= 0) {
            return false;
        }
        if (address.startsWith(OWN_FOLDER)) {
            return OWN_FILE.matcher(address.substring(OWN_FOLDER.length())).matches();
        }
        return isHttpsAddress(address);
    }

    private static boolean hasWhitespace(String s) {
        return s.chars().anyMatch(Character::isWhitespace);
    }

    private static boolean climbsUp(String s) {
        return s.contains("..") || s.toLowerCase(Locale.ROOT).contains("%2e%2e");
    }

    /** https with a real host name, and no "user@" part that could hide the real host. */
    private static boolean isHttpsAddress(String s) {
        try {
            URI uri = new URI(s);
            return "https".equalsIgnoreCase(uri.getScheme())
                    && uri.getHost() != null
                    && uri.getRawUserInfo() == null;
        } catch (URISyntaxException e) {
            return false;
        }
    }
}
