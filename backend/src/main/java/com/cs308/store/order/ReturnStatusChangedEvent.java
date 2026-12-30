package com.cs308.store.order;

/**
 * Published by ReturnService when a sales manager moves a return (SCRUM-66). It carries the status,
 * because the mail is sent a moment later and the return may have moved on by then.
 */
public record ReturnStatusChangedEvent(long returnId, ReturnStatus status) {
}
