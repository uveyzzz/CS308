package com.cs308.store.common;

/**
 * A check on one field that annotations cannot do, for example a wrong current password.
 * GlobalExceptionHandler turns it into 400 with fieldErrors = { field: message }, the same shape
 * as an annotation error, so the frontend shows it under that field.
 */
public class FieldValidationException extends RuntimeException {

    private final String field;

    public FieldValidationException(String field, String message) {
        super(message);
        this.field = field;
    }

    public String getField() {
        return field;
    }
}
