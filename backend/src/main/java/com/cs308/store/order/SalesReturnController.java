package com.cs308.store.order;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.cs308.store.common.PageResponse;

import jakarta.validation.Valid;

/** The sales manager's side of returns (requirement 16, SCRUM-66). */
@RestController
@RequestMapping("/api/admin/sales/returns")
@PreAuthorize("hasRole('SALES_MANAGER')")
public class SalesReturnController {

    private final ReturnService returnService;

    public SalesReturnController(ReturnService returnService) {
        this.returnService = returnService;
    }

    /** GET /api/admin/sales/returns?open=true: oldest first; leave open out for all returns. */
    @GetMapping
    public PageResponse<ReturnRow> returns(@RequestParam(required = false) Boolean open,
            @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size) {
        return returnService.list(open, page, size);
    }

    /** PATCH /api/admin/sales/returns/3 with {"status": "APPROVED"}: 409 if the step is not allowed. */
    @PatchMapping("/{returnId}")
    public ReturnSummary changeStatus(@PathVariable long returnId, @Valid @RequestBody ReturnStatusRequest request) {
        return returnService.changeStatus(returnId, request.status());
    }
}
