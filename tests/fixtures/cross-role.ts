/**
 * Real API payloads captured on 2026-12-04 from the local printy_api for the
 * same two jobs seen by all three roles (batch 4, QA BUG-018/017/019).
 * Job 3 (QR-20261204-0004) is dispatched to Kamau Quick Prints and the printer
 * is at "Artwork check". Job 4 (QR-20261204-0005) is completed.
 * Regenerate with qa/batch4/capture.py.
 */
/* eslint-disable */
export const CROSS_ROLE = {
 "buyerRow3": {
  "id": 3,
  "code": "QR-20261204-0004",
  "reference": "MJ-20261204-0004",
  "job_reference": "MJ-20261204-0004",
  "quote_reference": "Q-20261204-0005",
  "quote_request_reference": "QR-20261204-0004",
  "tracking_reference": "MJ-20261204-0004",
  "production_assignment_reference": "PA-0003",
  "status": "assigned",
  "assignment_status": "assigned",
  "section": "in_progress",
  "needs_attention": false,
  "muted": false,
  "next_step": {
   "current_stage": "assigned",
   "stage_label": "Assigned",
   "canonical_stage": "artwork_approval",
   "canonical_stage_label": "Artwork approval",
   "owner_role": "manager",
   "is_mine": false,
   "next_action": {
    "key": "none",
    "label": "Your manager is running production",
    "target": null,
    "actor": "manager",
    "params": {
     "job_id": 3,
     "owner_role": "manager"
    }
   },
   "due_at": "2026-12-17T13:00:00Z",
   "waiting_since": "2026-12-04T21:08:41.799390Z",
   "overdue_level": "none",
   "payment_confirmed": false,
   "artwork_satisfied": true,
   "artwork_confirmation_state": "not_required",
   "headline": "Your manager is running production",
   "explanation": "This step is waiting.",
   "reassurance": "No payment here \u2014 your money stays in escrow until you confirm delivery",
   "waiting_label": "Waiting on your manager",
   "phase": "production",
   "completed": false
  },
  "workflow": {
   "stages": [
    {
     "key": "quote",
     "label": "Quote",
     "index": 1,
     "state": "done",
     "is_current": false,
     "is_done": true,
     "is_action_needed": false
    },
    {
     "key": "artwork",
     "label": "Artwork",
     "index": 2,
     "state": "done",
     "is_current": false,
     "is_done": true,
     "is_action_needed": false
    },
    {
     "key": "payment",
     "label": "Payment",
     "index": 3,
     "state": "done",
     "is_current": false,
     "is_done": true,
     "is_action_needed": false
    },
    {
     "key": "production",
     "label": "Production",
     "index": 4,
     "state": "current",
     "is_current": true,
     "is_done": false,
     "is_action_needed": false,
     "substate": "Artwork check"
    },
    {
     "key": "finishing",
     "label": "Finishing",
     "index": 5,
     "state": "upcoming",
     "is_current": false,
     "is_done": false,
     "is_action_needed": false
    },
    {
     "key": "qc",
     "label": "Quality check",
     "index": 6,
     "state": "upcoming",
     "is_current": false,
     "is_done": false,
     "is_action_needed": false
    },
    {
     "key": "delivery",
     "label": "Delivery",
     "index": 7,
     "state": "upcoming",
     "is_current": false,
     "is_done": false,
     "is_action_needed": false
    }
   ],
   "current": {
    "key": "production",
    "index": 4,
    "label": "Production",
    "substate": "Artwork check",
    "state": "current"
   },
   "completed": false,
   "cancelled": false,
   "disputed": false,
   "owner": {
    "role": "manager",
    "label": "Waiting on your manager"
   },
   "next_action": {
    "code": "none",
    "label": "Your manager is running production",
    "target": null,
    "actor": "manager"
   },
   "is_action_needed": false,
   "due_at": "2026-12-17T13:00:00+00:00",
   "is_late": false
  },
  "timing": {
   "due_date": "2026-12-17T13:00:00Z",
   "current_stage": "production",
   "stage_label": "Production",
   "stage_owner": "manager",
   "next_action": "Your manager is running production",
   "stage_sla_hours": "40",
   "time_remaining_minutes": 18219,
   "is_late": false,
   "due_date_updated": false,
   "due_date_updated_old": null,
   "due_date_updated_new": null,
   "due_date_acknowledged_at": null
  },
  "quote_request_id": 4,
  "title": "Your Print Manager has done the pricing for you. Review the price and delivery date, then accept when you are ready - your money stays safe in escrow until you confirm delivery.",
  "pricing": {
   "client_total": "976.00",
   "printy_fee": null
  },
  "payment_confirmed": true,
  "payment_status": "confirmed"
 },
 "buyerRow4": {
  "id": 4,
  "code": "QR-20261204-0005",
  "reference": "MJ-20261204-0005",
  "job_reference": "MJ-20261204-0005",
  "quote_reference": "Q-20261204-0007",
  "quote_request_reference": "QR-20261204-0005",
  "tracking_reference": "MJ-20261204-0005",
  "production_assignment_reference": "PA-0002",
  "status": "completed",
  "assignment_status": "assigned",
  "section": "completed",
  "needs_attention": false,
  "muted": true,
  "next_step": {
   "current_stage": "completed",
   "stage_label": "Completed",
   "canonical_stage": "delivery",
   "canonical_stage_label": "Delivery",
   "owner_role": "none",
   "is_mine": false,
   "next_action": {
    "key": "none",
    "label": "No action needed",
    "target": null,
    "actor": "none",
    "params": {
     "job_id": 4,
     "owner_role": "none"
    }
   },
   "due_at": "2026-12-17T13:00:00Z",
   "waiting_since": "2026-12-04T20:58:00.005334Z",
   "overdue_level": "none",
   "payment_confirmed": false,
   "artwork_satisfied": true,
   "artwork_confirmation_state": "not_required",
   "headline": "Your job is complete.",
   "explanation": "Payout released per the escrow rules.",
   "reassurance": "No payment here \u2014 your money stays in escrow until you confirm delivery",
   "waiting_label": null,
   "phase": "outcome",
   "completed": true
  },
  "workflow": {
   "stages": [
    {
     "key": "quote",
     "label": "Quote",
     "index": 1,
     "state": "done",
     "is_current": false,
     "is_done": true,
     "is_action_needed": false
    },
    {
     "key": "artwork",
     "label": "Artwork",
     "index": 2,
     "state": "done",
     "is_current": false,
     "is_done": true,
     "is_action_needed": false
    },
    {
     "key": "payment",
     "label": "Payment",
     "index": 3,
     "state": "done",
     "is_current": false,
     "is_done": true,
     "is_action_needed": false
    },
    {
     "key": "production",
     "label": "Production",
     "index": 4,
     "state": "done",
     "is_current": false,
     "is_done": true,
     "is_action_needed": false
    },
    {
     "key": "finishing",
     "label": "Finishing",
     "index": 5,
     "state": "done",
     "is_current": false,
     "is_done": true,
     "is_action_needed": false
    },
    {
     "key": "qc",
     "label": "Quality check",
     "index": 6,
     "state": "done",
     "is_current": false,
     "is_done": true,
     "is_action_needed": false
    },
    {
     "key": "delivery",
     "label": "Delivery",
     "index": 7,
     "state": "done",
     "is_current": false,
     "is_done": true,
     "is_action_needed": false,
     "substate": "Completed"
    }
   ],
   "current": {
    "key": "delivery",
    "index": 7,
    "label": "Delivery",
    "substate": "Completed",
    "state": "done"
   },
   "completed": true,
   "cancelled": false,
   "disputed": false,
   "owner": {
    "role": "none",
    "label": "none"
   },
   "next_action": {
    "code": "none",
    "label": "No action needed",
    "target": null,
    "actor": "none"
   },
   "is_action_needed": false,
   "due_at": "2026-12-17T13:00:00+00:00",
   "is_late": false
  },
  "timing": {
   "due_date": "2026-12-17T13:00:00Z",
   "current_stage": "delivery",
   "stage_label": "Delivery",
   "stage_owner": "manager",
   "next_action": "Your manager is arranging delivery",
   "stage_sla_hours": "16",
   "time_remaining_minutes": 18219,
   "is_late": false,
   "due_date_updated": false,
   "due_date_updated_old": null,
   "due_date_updated_new": null,
   "due_date_acknowledged_at": null
  },
  "quote_request_id": 5,
  "title": "Your Print Manager has done the pricing for you. Review the price and delivery date, then accept when you are ready - your money stays safe in escrow until you confirm delivery.",
  "pricing": {
   "client_total": "976.00",
   "printy_fee": null
  },
  "payment_confirmed": true,
  "payment_status": "confirmed"
 },
 "managerRow3": {
  "id": 3,
  "code": "QR-20261204-0004",
  "reference": "MJ-20261204-0004",
  "job_reference": "MJ-20261204-0004",
  "quote_reference": "Q-20261204-0005",
  "quote_request_reference": "QR-20261204-0004",
  "tracking_reference": "MJ-20261204-0004",
  "production_assignment_reference": "PA-0003",
  "status": "assigned",
  "assignment_status": "assigned",
  "section": "in_progress",
  "needs_attention": false,
  "muted": false,
  "next_step": {
   "current_stage": "assigned",
   "stage_label": "Assigned",
   "canonical_stage": "artwork_approval",
   "canonical_stage_label": "Artwork approval",
   "owner_role": "printer",
   "is_mine": false,
   "next_action": {
    "key": "none",
    "label": "Waiting on the printer",
    "target": null,
    "actor": "printer",
    "params": {
     "job_id": 3,
     "owner_role": "printer"
    }
   },
   "due_at": "2026-12-17T13:00:00Z",
   "waiting_since": "2026-12-04T21:08:41.799390Z",
   "overdue_level": "none",
   "payment_confirmed": false,
   "artwork_satisfied": true,
   "artwork_confirmation_state": "not_required",
   "headline": "Waiting on the printer",
   "explanation": "This step is waiting.",
   "reassurance": "Every step is timestamped and visible to the job's parties",
   "waiting_label": "Waiting on the printer",
   "phase": "production",
   "completed": false
  },
  "workflow": {
   "stages": [
    {
     "key": "quote",
     "label": "Quote",
     "index": 1,
     "state": "done",
     "is_current": false,
     "is_done": true,
     "is_action_needed": false
    },
    {
     "key": "artwork",
     "label": "Artwork",
     "index": 2,
     "state": "done",
     "is_current": false,
     "is_done": true,
     "is_action_needed": false
    },
    {
     "key": "payment",
     "label": "Payment",
     "index": 3,
     "state": "done",
     "is_current": false,
     "is_done": true,
     "is_action_needed": false
    },
    {
     "key": "production",
     "label": "Production",
     "index": 4,
     "state": "current",
     "is_current": true,
     "is_done": false,
     "is_action_needed": false,
     "substate": "Artwork check"
    },
    {
     "key": "finishing",
     "label": "Finishing",
     "index": 5,
     "state": "upcoming",
     "is_current": false,
     "is_done": false,
     "is_action_needed": false
    },
    {
     "key": "qc",
     "label": "Quality check",
     "index": 6,
     "state": "upcoming",
     "is_current": false,
     "is_done": false,
     "is_action_needed": false
    },
    {
     "key": "delivery",
     "label": "Delivery",
     "index": 7,
     "state": "upcoming",
     "is_current": false,
     "is_done": false,
     "is_action_needed": false
    }
   ],
   "current": {
    "key": "production",
    "index": 4,
    "label": "Production",
    "substate": "Artwork check",
    "state": "current"
   },
   "completed": false,
   "cancelled": false,
   "disputed": false,
   "owner": {
    "role": "printer",
    "label": "Waiting on the printer"
   },
   "next_action": {
    "code": "none",
    "label": "Waiting on the printer",
    "target": null,
    "actor": "printer"
   },
   "is_action_needed": false,
   "due_at": "2026-12-17T13:00:00+00:00",
   "is_late": false
  },
  "timing": {
   "due_date": "2026-12-17T13:00:00Z",
   "current_stage": "production",
   "stage_label": "Production",
   "stage_owner": "printer",
   "next_action": "Print the job",
   "stage_sla_hours": "40",
   "time_remaining_minutes": 18219,
   "is_late": false,
   "lateness_minutes": 0,
   "revision_count": 0,
   "stage_timestamps": {
    "anchor": "2026-12-04T20:01:28.097818Z",
    "current_stage": "production",
    "stages": [
     {
      "stage": "quote_accepted",
      "label": "Quote accepted",
      "owner": "buyer",
      "sla_hours": "4",
      "started_at": "2026-12-04T20:01:28.097818Z",
      "due_at": "2026-12-07T09:00:00Z",
      "is_current": false
     },
     {
      "stage": "artwork_approval",
      "label": "Artwork approval",
      "owner": "manager",
      "sla_hours": "12",
      "started_at": "2026-12-07T09:00:00Z",
      "due_at": "2026-12-08T11:00:00Z",
      "is_current": false
     },
     {
      "stage": "production",
      "label": "Production",
      "owner": "printer",
      "sla_hours": "40",
      "started_at": "2026-12-08T11:00:00Z",
      "due_at": "2026-12-14T11:00:00Z",
      "is_current": true
     },
     {
      "stage": "qc",
      "label": "Quality check",
      "owner": "printer",
      "sla_hours": "8",
      "started_at": "2026-12-14T11:00:00Z",
      "due_at": "2026-12-15T09:00:00Z",
      "is_current": false
     },
     {
      "stage": "delivery",
      "label": "Delivery",
      "owner": "printer",
      "sla_hours": "16",
      "started_at": "2026-12-15T09:00:00Z",
      "due_at": "2026-12-16T15:00:00Z",
      "is_current": false
     }
    ]
   },
   "due_date_updated": false,
   "due_date_updated_old": null,
   "due_date_updated_new": null,
   "due_date_acknowledged_at": null
  },
  "quote_request_id": 4,
  "title": "Your Print Manager has done the pricing for you. Review the price and delivery date, then accept when you are ready - your money stays safe in escrow until you confirm delivery.",
  "pricing": {
   "production_cost": "610.00",
   "shop_payout": "610.00",
   "client_total": "976.00",
   "broker_payout": "220.00",
   "printy_fee": "146.00"
  },
  "payment_confirmed": true,
  "payment_status": "confirmed",
  "client_name": "Wanjiku QA",
  "assigned_shop_id": 1,
  "assigned_shop_name": "Kamau Quick Prints",
  "dispatched_at": "2026-12-04T21:08:41.267232Z",
  "from_quote_ref": "QR-20261204-0004",
  "is_late": false
 },
 "managerRow4": {
  "id": 4,
  "code": "QR-20261204-0005",
  "reference": "MJ-20261204-0005",
  "job_reference": "MJ-20261204-0005",
  "quote_reference": "Q-20261204-0007",
  "quote_request_reference": "QR-20261204-0005",
  "tracking_reference": "MJ-20261204-0005",
  "production_assignment_reference": "PA-0002",
  "status": "completed",
  "assignment_status": "assigned",
  "section": "completed",
  "needs_attention": false,
  "muted": true,
  "next_step": {
   "current_stage": "completed",
   "stage_label": "Completed",
   "canonical_stage": "delivery",
   "canonical_stage_label": "Delivery",
   "owner_role": "none",
   "is_mine": false,
   "next_action": {
    "key": "none",
    "label": "No action needed",
    "target": null,
    "actor": "none",
    "params": {
     "job_id": 4,
     "owner_role": "none"
    }
   },
   "due_at": "2026-12-17T13:00:00Z",
   "waiting_since": "2026-12-04T20:58:00.005334Z",
   "overdue_level": "none",
   "payment_confirmed": false,
   "artwork_satisfied": true,
   "artwork_confirmation_state": "not_required",
   "headline": "Job completed",
   "explanation": "Payout released per the escrow rules.",
   "reassurance": "Every step is timestamped and visible to the job's parties",
   "waiting_label": null,
   "phase": "outcome",
   "completed": true
  },
  "workflow": {
   "stages": [
    {
     "key": "quote",
     "label": "Quote",
     "index": 1,
     "state": "done",
     "is_current": false,
     "is_done": true,
     "is_action_needed": false
    },
    {
     "key": "artwork",
     "label": "Artwork",
     "index": 2,
     "state": "done",
     "is_current": false,
     "is_done": true,
     "is_action_needed": false
    },
    {
     "key": "payment",
     "label": "Payment",
     "index": 3,
     "state": "done",
     "is_current": false,
     "is_done": true,
     "is_action_needed": false
    },
    {
     "key": "production",
     "label": "Production",
     "index": 4,
     "state": "done",
     "is_current": false,
     "is_done": true,
     "is_action_needed": false
    },
    {
     "key": "finishing",
     "label": "Finishing",
     "index": 5,
     "state": "done",
     "is_current": false,
     "is_done": true,
     "is_action_needed": false
    },
    {
     "key": "qc",
     "label": "Quality check",
     "index": 6,
     "state": "done",
     "is_current": false,
     "is_done": true,
     "is_action_needed": false
    },
    {
     "key": "delivery",
     "label": "Delivery",
     "index": 7,
     "state": "done",
     "is_current": false,
     "is_done": true,
     "is_action_needed": false,
     "substate": "Completed"
    }
   ],
   "current": {
    "key": "delivery",
    "index": 7,
    "label": "Delivery",
    "substate": "Completed",
    "state": "done"
   },
   "completed": true,
   "cancelled": false,
   "disputed": false,
   "owner": {
    "role": "none",
    "label": "none"
   },
   "next_action": {
    "code": "none",
    "label": "No action needed",
    "target": null,
    "actor": "none"
   },
   "is_action_needed": false,
   "due_at": "2026-12-17T13:00:00+00:00",
   "is_late": false
  },
  "timing": {
   "due_date": "2026-12-17T13:00:00Z",
   "current_stage": "delivery",
   "stage_label": "Delivery",
   "stage_owner": "printer",
   "next_action": "Deliver or hand off the job",
   "stage_sla_hours": "16",
   "time_remaining_minutes": 18219,
   "is_late": false,
   "lateness_minutes": 0,
   "revision_count": 0,
   "stage_timestamps": {
    "anchor": "2026-12-04T20:05:58.943203Z",
    "current_stage": "delivery",
    "stages": [
     {
      "stage": "quote_accepted",
      "label": "Quote accepted",
      "owner": "buyer",
      "sla_hours": "4",
      "started_at": "2026-12-04T20:05:58.943203Z",
      "due_at": "2026-12-07T09:00:00Z",
      "is_current": false
     },
     {
      "stage": "artwork_approval",
      "label": "Artwork approval",
      "owner": "manager",
      "sla_hours": "12",
      "started_at": "2026-12-07T09:00:00Z",
      "due_at": "2026-12-08T11:00:00Z",
      "is_current": false
     },
     {
      "stage": "production",
      "label": "Production",
      "owner": "printer",
      "sla_hours": "40",
      "started_at": "2026-12-08T11:00:00Z",
      "due_at": "2026-12-14T11:00:00Z",
      "is_current": false
     },
     {
      "stage": "qc",
      "label": "Quality check",
      "owner": "printer",
      "sla_hours": "8",
      "started_at": "2026-12-14T11:00:00Z",
      "due_at": "2026-12-15T09:00:00Z",
      "is_current": false
     },
     {
      "stage": "delivery",
      "label": "Delivery",
      "owner": "printer",
      "sla_hours": "16",
      "started_at": "2026-12-15T09:00:00Z",
      "due_at": "2026-12-16T15:00:00Z",
      "is_current": true
     }
    ]
   },
   "due_date_updated": false,
   "due_date_updated_old": null,
   "due_date_updated_new": null,
   "due_date_acknowledged_at": null
  },
  "quote_request_id": 5,
  "title": "Your Print Manager has done the pricing for you. Review the price and delivery date, then accept when you are ready - your money stays safe in escrow until you confirm delivery.",
  "pricing": {
   "production_cost": "610.00",
   "shop_payout": "610.00",
   "client_total": "976.00",
   "broker_payout": "220.00",
   "printy_fee": "146.00"
  },
  "payment_confirmed": true,
  "payment_status": "confirmed",
  "client_name": "Wanjiku QA",
  "assigned_shop_id": 1,
  "assigned_shop_name": "Kamau Quick Prints",
  "dispatched_at": "2026-12-04T20:54:27.667040Z",
  "from_quote_ref": "QR-20261204-0005",
  "is_late": false
 },
 "printerRow3": {
  "id": 3,
  "managed_job": 3,
  "managed_reference": "MJ-20261204-0004",
  "job_reference": "MJ-20261204-0004",
  "quote_reference": "Q-20261204-0005",
  "quote_request_reference": "QR-20261204-0004",
  "assignment_reference": "PA-0003",
  "status": "accepted",
  "managed_job_status": "assigned",
  "production_stage_label": "Accepted",
  "printer_action": {
   "stage_key": "artwork_check",
   "stage_label": "Artwork check",
   "action": "completed",
   "label": "Artwork checked",
   "kind": "advance"
  },
  "printer_workflow": {
   "current_stage": "artwork_check",
   "current_stage_label": "Artwork check",
   "current_note": "Artwork check",
   "stages": [
    {
     "key": "artwork_check",
     "label": "Artwork check",
     "kind": "single",
     "state": "current",
     "started_at": null,
     "completed_at": null,
     "time_taken_minutes": null,
     "budget_minutes": 60,
     "is_overdue": false,
     "start_action": "",
     "done_action": "Artwork checked"
    },
    {
     "key": "printing",
     "label": "Printing",
     "kind": "start_done",
     "state": "upcoming",
     "started_at": null,
     "completed_at": null,
     "time_taken_minutes": null,
     "budget_minutes": 180,
     "is_overdue": false,
     "start_action": "Start printing",
     "done_action": "Printing done"
    },
    {
     "key": "quality_check",
     "label": "Quality check",
     "kind": "single",
     "state": "upcoming",
     "started_at": null,
     "completed_at": null,
     "time_taken_minutes": null,
     "budget_minutes": 30,
     "is_overdue": false,
     "start_action": "",
     "done_action": "QC passed"
    },
    {
     "key": "ready_for_dispatch",
     "label": "Ready for dispatch",
     "kind": "single",
     "state": "upcoming",
     "started_at": null,
     "completed_at": null,
     "time_taken_minutes": null,
     "budget_minutes": 30,
     "is_overdue": false,
     "start_action": "",
     "done_action": "Ready for dispatch"
    }
   ],
   "time_taken_minutes": 0,
   "paid": true,
   "finished": false
  },
  "next_step": {
   "current_stage": "assigned",
   "stage_label": "Assigned",
   "canonical_stage": "artwork_approval",
   "canonical_stage_label": "Artwork approval",
   "owner_role": "printer",
   "is_mine": true,
   "next_action": {
    "key": "advance_production",
    "label": "Artwork checked",
    "target": "/app/printer?assignment=3",
    "actor": "printer",
    "params": {
     "job_id": 3,
     "assignment_id": 3,
     "owner_role": "printer"
    }
   },
   "due_at": "2026-12-17T13:00:00Z",
   "waiting_since": "2026-12-04T21:08:41.799390Z",
   "overdue_level": "none",
   "payment_confirmed": false,
   "artwork_satisfied": true,
   "artwork_confirmation_state": "not_required",
   "headline": "Artwork checked",
   "explanation": "Mark the next production stage as complete.",
   "reassurance": "Every step is timestamped and visible to the job's parties",
   "waiting_label": "Waiting on you",
   "phase": "production",
   "completed": false
  },
  "section": "in_progress",
  "section_label": "In progress",
  "needs_attention": true,
  "muted": false,
  "payout_amount": "610.00",
  "timing": {
   "due_date": "2026-12-17T13:00:00Z",
   "current_stage": "production",
   "stage_label": "Production",
   "stage_owner": "printer",
   "next_action": "Print the job",
   "stage_sla_hours": "40",
   "time_remaining_minutes": 18219,
   "is_late": false,
   "stage_timestamps": {
    "anchor": "2026-12-04T20:01:28.097818Z",
    "current_stage": "production",
    "stages": [
     {
      "stage": "quote_accepted",
      "label": "Quote accepted",
      "owner": "buyer",
      "sla_hours": "4",
      "started_at": "2026-12-04T20:01:28.097818Z",
      "due_at": "2026-12-07T09:00:00Z",
      "is_current": false
     },
     {
      "stage": "artwork_approval",
      "label": "Artwork approval",
      "owner": "manager",
      "sla_hours": "12",
      "started_at": "2026-12-07T09:00:00Z",
      "due_at": "2026-12-08T11:00:00Z",
      "is_current": false
     },
     {
      "stage": "production",
      "label": "Production",
      "owner": "printer",
      "sla_hours": "40",
      "started_at": "2026-12-08T11:00:00Z",
      "due_at": "2026-12-14T11:00:00Z",
      "is_current": true
     },
     {
      "stage": "qc",
      "label": "Quality check",
      "owner": "printer",
      "sla_hours": "8",
      "started_at": "2026-12-14T11:00:00Z",
      "due_at": "2026-12-15T09:00:00Z",
      "is_current": false
     },
     {
      "stage": "delivery",
      "label": "Delivery",
      "owner": "printer",
      "sla_hours": "16",
      "started_at": "2026-12-15T09:00:00Z",
      "due_at": "2026-12-16T15:00:00Z",
      "is_current": false
     }
    ]
   }
  },
  "shop_name": "Kamau Quick Prints"
 },
 "printerRow4": {
  "id": 2,
  "managed_job": 4,
  "managed_reference": "MJ-20261204-0005",
  "job_reference": "MJ-20261204-0005",
  "quote_reference": "Q-20261204-0007",
  "quote_request_reference": "QR-20261204-0005",
  "assignment_reference": "PA-0002",
  "status": "completed",
  "managed_job_status": "completed",
  "production_stage_label": "Completed",
  "printer_action": {
   "stage_key": "",
   "stage_label": "",
   "action": "",
   "label": "",
   "kind": ""
  },
  "printer_workflow": {
   "current_stage": "",
   "current_stage_label": "",
   "current_note": "",
   "stages": [
    {
     "key": "artwork_check",
     "label": "Artwork check",
     "kind": "single",
     "state": "done",
     "started_at": null,
     "completed_at": "2026-12-04T20:54:38.133924+00:00",
     "time_taken_minutes": 0,
     "budget_minutes": 60,
     "is_overdue": false,
     "start_action": "",
     "done_action": "Artwork checked"
    },
    {
     "key": "printing",
     "label": "Printing",
     "kind": "start_done",
     "state": "done",
     "started_at": "2026-12-04T20:54:39.366599+00:00",
     "completed_at": "2026-12-04T20:54:40.620578+00:00",
     "time_taken_minutes": 0,
     "budget_minutes": 180,
     "is_overdue": false,
     "start_action": "Start printing",
     "done_action": "Printing done"
    },
    {
     "key": "quality_check",
     "label": "Quality check",
     "kind": "single",
     "state": "done",
     "started_at": null,
     "completed_at": "2026-12-04T20:56:41.107223+00:00",
     "time_taken_minutes": 2,
     "budget_minutes": 30,
     "is_overdue": false,
     "start_action": "",
     "done_action": "QC passed"
    },
    {
     "key": "ready_for_dispatch",
     "label": "Ready for dispatch",
     "kind": "single",
     "state": "done",
     "started_at": null,
     "completed_at": "2026-12-04T20:56:43.674277+00:00",
     "time_taken_minutes": 0,
     "budget_minutes": 30,
     "is_overdue": false,
     "start_action": "",
     "done_action": "Ready for dispatch"
    }
   ],
   "time_taken_minutes": 2,
   "paid": true,
   "finished": true
  },
  "next_step": {
   "current_stage": "completed",
   "stage_label": "Completed",
   "canonical_stage": "delivery",
   "canonical_stage_label": "Delivery",
   "owner_role": "none",
   "is_mine": false,
   "next_action": {
    "key": "none",
    "label": "No action needed",
    "target": null,
    "actor": "none",
    "params": {
     "job_id": 4,
     "owner_role": "none"
    }
   },
   "due_at": "2026-12-17T13:00:00Z",
   "waiting_since": "2026-12-04T20:58:00.005334Z",
   "overdue_level": "none",
   "payment_confirmed": false,
   "artwork_satisfied": true,
   "artwork_confirmation_state": "not_required",
   "headline": "Job completed",
   "explanation": "Payout released per the escrow rules.",
   "reassurance": "Every step is timestamped and visible to the job's parties",
   "waiting_label": null,
   "phase": "outcome",
   "completed": true
  },
  "section": "completed",
  "section_label": "Completed and paid",
  "needs_attention": false,
  "muted": true,
  "payout_amount": "610.00",
  "timing": {
   "due_date": "2026-12-17T13:00:00Z",
   "current_stage": "delivery",
   "stage_label": "Delivery",
   "stage_owner": "printer",
   "next_action": "Deliver or hand off the job",
   "stage_sla_hours": "16",
   "time_remaining_minutes": 18219,
   "is_late": false,
   "stage_timestamps": {
    "anchor": "2026-12-04T20:05:58.943203Z",
    "current_stage": "delivery",
    "stages": [
     {
      "stage": "quote_accepted",
      "label": "Quote accepted",
      "owner": "buyer",
      "sla_hours": "4",
      "started_at": "2026-12-04T20:05:58.943203Z",
      "due_at": "2026-12-07T09:00:00Z",
      "is_current": false
     },
     {
      "stage": "artwork_approval",
      "label": "Artwork approval",
      "owner": "manager",
      "sla_hours": "12",
      "started_at": "2026-12-07T09:00:00Z",
      "due_at": "2026-12-08T11:00:00Z",
      "is_current": false
     },
     {
      "stage": "production",
      "label": "Production",
      "owner": "printer",
      "sla_hours": "40",
      "started_at": "2026-12-08T11:00:00Z",
      "due_at": "2026-12-14T11:00:00Z",
      "is_current": false
     },
     {
      "stage": "qc",
      "label": "Quality check",
      "owner": "printer",
      "sla_hours": "8",
      "started_at": "2026-12-14T11:00:00Z",
      "due_at": "2026-12-15T09:00:00Z",
      "is_current": false
     },
     {
      "stage": "delivery",
      "label": "Delivery",
      "owner": "printer",
      "sla_hours": "16",
      "started_at": "2026-12-15T09:00:00Z",
      "due_at": "2026-12-16T15:00:00Z",
      "is_current": true
     }
    ]
   }
  },
  "shop_name": "Kamau Quick Prints"
 },
 "buyerCard3": {
  "id": 3,
  "code": "QR-20261204-0004",
  "title": "Your Print Manager has done the pricing for you. Review the price and delivery date, then accept when you are ready - your money stays safe in escrow until you confirm delivery.",
  "stage": {
   "key": "artwork_approval",
   "label": "Artwork approval"
  },
  "owner": {
   "role": "manager",
   "label": "Waiting on your manager"
  },
  "next_action": {
   "code": "none",
   "label": "Your manager is running production",
   "actor": "manager",
   "params": {
    "job_id": 3,
    "owner_role": "manager"
   }
  },
  "due": {
   "due_date": "2026-12-17T13:00:00Z",
   "stage_sla_hours": "40",
   "time_remaining_minutes": 18219,
   "is_late": false,
   "due_date_updated": false,
   "due_date_updated_old": null,
   "due_date_updated_new": null,
   "due_date_acknowledged_at": null
  },
  "workflow": {
   "stages": [
    {
     "key": "quote",
     "label": "Quote",
     "index": 1,
     "state": "done",
     "is_current": false,
     "is_done": true,
     "is_action_needed": false
    },
    {
     "key": "artwork",
     "label": "Artwork",
     "index": 2,
     "state": "done",
     "is_current": false,
     "is_done": true,
     "is_action_needed": false
    },
    {
     "key": "payment",
     "label": "Payment",
     "index": 3,
     "state": "done",
     "is_current": false,
     "is_done": true,
     "is_action_needed": false
    },
    {
     "key": "production",
     "label": "Production",
     "index": 4,
     "state": "current",
     "is_current": true,
     "is_done": false,
     "is_action_needed": false,
     "substate": "Artwork check"
    },
    {
     "key": "finishing",
     "label": "Finishing",
     "index": 5,
     "state": "upcoming",
     "is_current": false,
     "is_done": false,
     "is_action_needed": false
    },
    {
     "key": "qc",
     "label": "Quality check",
     "index": 6,
     "state": "upcoming",
     "is_current": false,
     "is_done": false,
     "is_action_needed": false
    },
    {
     "key": "delivery",
     "label": "Delivery",
     "index": 7,
     "state": "upcoming",
     "is_current": false,
     "is_done": false,
     "is_action_needed": false
    }
   ],
   "current": {
    "key": "production",
    "index": 4,
    "label": "Production",
    "substate": "Artwork check",
    "state": "current"
   },
   "completed": false,
   "cancelled": false,
   "disputed": false,
   "owner": {
    "role": "manager",
    "label": "Waiting on your manager"
   },
   "next_action": {
    "code": "none",
    "label": "Your manager is running production",
    "target": null,
    "actor": "manager"
   },
   "is_action_needed": false,
   "due_at": "2026-12-17T13:00:00+00:00",
   "is_late": false
  },
  "secondary_actions": [
   {
    "code": "message",
    "label": "Message"
   },
   {
    "code": "history",
    "label": "History"
   }
  ],
  "intake_path": "manager",
  "manager": {
   "id": 8,
   "name": "Otieno Manager QA"
  }
 },
 "buyerCard4": {
  "id": 4,
  "code": "QR-20261204-0005",
  "title": "Your Print Manager has done the pricing for you. Review the price and delivery date, then accept when you are ready - your money stays safe in escrow until you confirm delivery.",
  "stage": {
   "key": "delivery",
   "label": "Delivery"
  },
  "owner": {
   "role": "none",
   "label": "No action needed"
  },
  "next_action": {
   "code": "none",
   "label": "No action needed",
   "actor": "none",
   "params": {
    "job_id": 4,
    "owner_role": "none"
   }
  },
  "due": {
   "due_date": "2026-12-17T13:00:00Z",
   "stage_sla_hours": "16",
   "time_remaining_minutes": 18219,
   "is_late": false,
   "due_date_updated": false,
   "due_date_updated_old": null,
   "due_date_updated_new": null,
   "due_date_acknowledged_at": null
  },
  "workflow": {
   "stages": [
    {
     "key": "quote",
     "label": "Quote",
     "index": 1,
     "state": "done",
     "is_current": false,
     "is_done": true,
     "is_action_needed": false
    },
    {
     "key": "artwork",
     "label": "Artwork",
     "index": 2,
     "state": "done",
     "is_current": false,
     "is_done": true,
     "is_action_needed": false
    },
    {
     "key": "payment",
     "label": "Payment",
     "index": 3,
     "state": "done",
     "is_current": false,
     "is_done": true,
     "is_action_needed": false
    },
    {
     "key": "production",
     "label": "Production",
     "index": 4,
     "state": "done",
     "is_current": false,
     "is_done": true,
     "is_action_needed": false
    },
    {
     "key": "finishing",
     "label": "Finishing",
     "index": 5,
     "state": "done",
     "is_current": false,
     "is_done": true,
     "is_action_needed": false
    },
    {
     "key": "qc",
     "label": "Quality check",
     "index": 6,
     "state": "done",
     "is_current": false,
     "is_done": true,
     "is_action_needed": false
    },
    {
     "key": "delivery",
     "label": "Delivery",
     "index": 7,
     "state": "done",
     "is_current": false,
     "is_done": true,
     "is_action_needed": false,
     "substate": "Completed"
    }
   ],
   "current": {
    "key": "delivery",
    "index": 7,
    "label": "Delivery",
    "substate": "Completed",
    "state": "done"
   },
   "completed": true,
   "cancelled": false,
   "disputed": false,
   "owner": {
    "role": "none",
    "label": "none"
   },
   "next_action": {
    "code": "none",
    "label": "No action needed",
    "target": null,
    "actor": "none"
   },
   "is_action_needed": false,
   "due_at": "2026-12-17T13:00:00+00:00",
   "is_late": false
  },
  "secondary_actions": [
   {
    "code": "message",
    "label": "Message"
   },
   {
    "code": "history",
    "label": "History"
   }
  ],
  "intake_path": "manager",
  "manager": {
   "id": 8,
   "name": "Otieno Manager QA"
  }
 },
 "managerCard3": {
  "id": 3,
  "code": "QR-20261204-0004",
  "title": "Your Print Manager has done the pricing for you. Review the price and delivery date, then accept when you are ready - your money stays safe in escrow until you confirm delivery.",
  "stage": {
   "key": "artwork_approval",
   "label": "Artwork approval"
  },
  "owner": {
   "role": "printer",
   "label": "Waiting on the printer"
  },
  "next_action": {
   "code": "none",
   "label": "Waiting on the printer",
   "actor": "printer",
   "params": {
    "job_id": 3,
    "owner_role": "printer"
   }
  },
  "due": {
   "due_date": "2026-12-17T13:00:00Z",
   "stage_sla_hours": "40",
   "time_remaining_minutes": 18219,
   "is_late": false,
   "lateness_minutes": 0,
   "revision_count": 0,
   "stage_timestamps": {
    "anchor": "2026-12-04T20:01:28.097818Z",
    "current_stage": "production",
    "stages": [
     {
      "stage": "quote_accepted",
      "label": "Quote accepted",
      "owner": "buyer",
      "sla_hours": "4",
      "started_at": "2026-12-04T20:01:28.097818Z",
      "due_at": "2026-12-07T09:00:00Z",
      "is_current": false
     },
     {
      "stage": "artwork_approval",
      "label": "Artwork approval",
      "owner": "manager",
      "sla_hours": "12",
      "started_at": "2026-12-07T09:00:00Z",
      "due_at": "2026-12-08T11:00:00Z",
      "is_current": false
     },
     {
      "stage": "production",
      "label": "Production",
      "owner": "printer",
      "sla_hours": "40",
      "started_at": "2026-12-08T11:00:00Z",
      "due_at": "2026-12-14T11:00:00Z",
      "is_current": true
     },
     {
      "stage": "qc",
      "label": "Quality check",
      "owner": "printer",
      "sla_hours": "8",
      "started_at": "2026-12-14T11:00:00Z",
      "due_at": "2026-12-15T09:00:00Z",
      "is_current": false
     },
     {
      "stage": "delivery",
      "label": "Delivery",
      "owner": "printer",
      "sla_hours": "16",
      "started_at": "2026-12-15T09:00:00Z",
      "due_at": "2026-12-16T15:00:00Z",
      "is_current": false
     }
    ]
   },
   "due_date_updated": false,
   "due_date_updated_old": null,
   "due_date_updated_new": null,
   "due_date_acknowledged_at": null
  },
  "workflow": {
   "stages": [
    {
     "key": "quote",
     "label": "Quote",
     "index": 1,
     "state": "done",
     "is_current": false,
     "is_done": true,
     "is_action_needed": false
    },
    {
     "key": "artwork",
     "label": "Artwork",
     "index": 2,
     "state": "done",
     "is_current": false,
     "is_done": true,
     "is_action_needed": false
    },
    {
     "key": "payment",
     "label": "Payment",
     "index": 3,
     "state": "done",
     "is_current": false,
     "is_done": true,
     "is_action_needed": false
    },
    {
     "key": "production",
     "label": "Production",
     "index": 4,
     "state": "current",
     "is_current": true,
     "is_done": false,
     "is_action_needed": false,
     "substate": "Artwork check"
    },
    {
     "key": "finishing",
     "label": "Finishing",
     "index": 5,
     "state": "upcoming",
     "is_current": false,
     "is_done": false,
     "is_action_needed": false
    },
    {
     "key": "qc",
     "label": "Quality check",
     "index": 6,
     "state": "upcoming",
     "is_current": false,
     "is_done": false,
     "is_action_needed": false
    },
    {
     "key": "delivery",
     "label": "Delivery",
     "index": 7,
     "state": "upcoming",
     "is_current": false,
     "is_done": false,
     "is_action_needed": false
    }
   ],
   "current": {
    "key": "production",
    "index": 4,
    "label": "Production",
    "substate": "Artwork check",
    "state": "current"
   },
   "completed": false,
   "cancelled": false,
   "disputed": false,
   "owner": {
    "role": "printer",
    "label": "Waiting on the printer"
   },
   "next_action": {
    "code": "none",
    "label": "Waiting on the printer",
    "target": null,
    "actor": "printer"
   },
   "is_action_needed": false,
   "due_at": "2026-12-17T13:00:00+00:00",
   "is_late": false
  },
  "secondary_actions": [
   {
    "code": "hold",
    "label": "Hold"
   },
   {
    "code": "adjust",
    "label": "Adjust"
   },
   {
    "code": "message",
    "label": "Message"
   },
   {
    "code": "history",
    "label": "History"
   }
  ],
  "intake_path": "manager",
  "shop": {
   "id": 1,
   "name": "Kamau Quick Prints"
  },
  "client": {
   "id": 6,
   "name": "Wanjiku QA"
  }
 },
 "managerCard4": {
  "id": 4,
  "code": "QR-20261204-0005",
  "title": "Your Print Manager has done the pricing for you. Review the price and delivery date, then accept when you are ready - your money stays safe in escrow until you confirm delivery.",
  "stage": {
   "key": "delivery",
   "label": "Delivery"
  },
  "owner": {
   "role": "none",
   "label": "No action needed"
  },
  "next_action": {
   "code": "none",
   "label": "No action needed",
   "actor": "none",
   "params": {
    "job_id": 4,
    "owner_role": "none"
   }
  },
  "due": {
   "due_date": "2026-12-17T13:00:00Z",
   "stage_sla_hours": "16",
   "time_remaining_minutes": 18219,
   "is_late": false,
   "lateness_minutes": 0,
   "revision_count": 0,
   "stage_timestamps": {
    "anchor": "2026-12-04T20:05:58.943203Z",
    "current_stage": "delivery",
    "stages": [
     {
      "stage": "quote_accepted",
      "label": "Quote accepted",
      "owner": "buyer",
      "sla_hours": "4",
      "started_at": "2026-12-04T20:05:58.943203Z",
      "due_at": "2026-12-07T09:00:00Z",
      "is_current": false
     },
     {
      "stage": "artwork_approval",
      "label": "Artwork approval",
      "owner": "manager",
      "sla_hours": "12",
      "started_at": "2026-12-07T09:00:00Z",
      "due_at": "2026-12-08T11:00:00Z",
      "is_current": false
     },
     {
      "stage": "production",
      "label": "Production",
      "owner": "printer",
      "sla_hours": "40",
      "started_at": "2026-12-08T11:00:00Z",
      "due_at": "2026-12-14T11:00:00Z",
      "is_current": false
     },
     {
      "stage": "qc",
      "label": "Quality check",
      "owner": "printer",
      "sla_hours": "8",
      "started_at": "2026-12-14T11:00:00Z",
      "due_at": "2026-12-15T09:00:00Z",
      "is_current": false
     },
     {
      "stage": "delivery",
      "label": "Delivery",
      "owner": "printer",
      "sla_hours": "16",
      "started_at": "2026-12-15T09:00:00Z",
      "due_at": "2026-12-16T15:00:00Z",
      "is_current": true
     }
    ]
   },
   "due_date_updated": false,
   "due_date_updated_old": null,
   "due_date_updated_new": null,
   "due_date_acknowledged_at": null
  },
  "workflow": {
   "stages": [
    {
     "key": "quote",
     "label": "Quote",
     "index": 1,
     "state": "done",
     "is_current": false,
     "is_done": true,
     "is_action_needed": false
    },
    {
     "key": "artwork",
     "label": "Artwork",
     "index": 2,
     "state": "done",
     "is_current": false,
     "is_done": true,
     "is_action_needed": false
    },
    {
     "key": "payment",
     "label": "Payment",
     "index": 3,
     "state": "done",
     "is_current": false,
     "is_done": true,
     "is_action_needed": false
    },
    {
     "key": "production",
     "label": "Production",
     "index": 4,
     "state": "done",
     "is_current": false,
     "is_done": true,
     "is_action_needed": false
    },
    {
     "key": "finishing",
     "label": "Finishing",
     "index": 5,
     "state": "done",
     "is_current": false,
     "is_done": true,
     "is_action_needed": false
    },
    {
     "key": "qc",
     "label": "Quality check",
     "index": 6,
     "state": "done",
     "is_current": false,
     "is_done": true,
     "is_action_needed": false
    },
    {
     "key": "delivery",
     "label": "Delivery",
     "index": 7,
     "state": "done",
     "is_current": false,
     "is_done": true,
     "is_action_needed": false,
     "substate": "Completed"
    }
   ],
   "current": {
    "key": "delivery",
    "index": 7,
    "label": "Delivery",
    "substate": "Completed",
    "state": "done"
   },
   "completed": true,
   "cancelled": false,
   "disputed": false,
   "owner": {
    "role": "none",
    "label": "none"
   },
   "next_action": {
    "code": "none",
    "label": "No action needed",
    "target": null,
    "actor": "none"
   },
   "is_action_needed": false,
   "due_at": "2026-12-17T13:00:00+00:00",
   "is_late": false
  },
  "secondary_actions": [
   {
    "code": "hold",
    "label": "Hold"
   },
   {
    "code": "adjust",
    "label": "Adjust"
   },
   {
    "code": "message",
    "label": "Message"
   },
   {
    "code": "history",
    "label": "History"
   }
  ],
  "intake_path": "manager",
  "shop": {
   "id": 1,
   "name": "Kamau Quick Prints"
  },
  "client": {
   "id": 6,
   "name": "Wanjiku QA"
  }
 },
 "printerCard3": {
  "id": 3,
  "code": "QR-20261204-0004",
  "title": "Your Print Manager has done the pricing for you. Review the price and delivery date, then accept when you are ready - your money stays safe in escrow until you confirm delivery.",
  "stage": {
   "key": "artwork_approval",
   "label": "Artwork approval"
  },
  "owner": {
   "role": "printer",
   "label": "Waiting on you"
  },
  "next_action": {
   "code": "advance_production",
   "label": "Artwork checked",
   "actor": "printer",
   "params": {
    "job_id": 3,
    "assignment_id": 3,
    "owner_role": "printer"
   }
  },
  "due": {
   "due_date": "2026-12-17T13:00:00Z",
   "stage_sla_hours": "40",
   "time_remaining_minutes": 18219,
   "is_late": false,
   "stage_timestamps": {
    "anchor": "2026-12-04T20:01:28.097818Z",
    "current_stage": "production",
    "stages": [
     {
      "stage": "quote_accepted",
      "label": "Quote accepted",
      "owner": "buyer",
      "sla_hours": "4",
      "started_at": "2026-12-04T20:01:28.097818Z",
      "due_at": "2026-12-07T09:00:00Z",
      "is_current": false
     },
     {
      "stage": "artwork_approval",
      "label": "Artwork approval",
      "owner": "manager",
      "sla_hours": "12",
      "started_at": "2026-12-07T09:00:00Z",
      "due_at": "2026-12-08T11:00:00Z",
      "is_current": false
     },
     {
      "stage": "production",
      "label": "Production",
      "owner": "printer",
      "sla_hours": "40",
      "started_at": "2026-12-08T11:00:00Z",
      "due_at": "2026-12-14T11:00:00Z",
      "is_current": true
     },
     {
      "stage": "qc",
      "label": "Quality check",
      "owner": "printer",
      "sla_hours": "8",
      "started_at": "2026-12-14T11:00:00Z",
      "due_at": "2026-12-15T09:00:00Z",
      "is_current": false
     },
     {
      "stage": "delivery",
      "label": "Delivery",
      "owner": "printer",
      "sla_hours": "16",
      "started_at": "2026-12-15T09:00:00Z",
      "due_at": "2026-12-16T15:00:00Z",
      "is_current": false
     }
    ]
   }
  },
  "workflow": {
   "stages": [
    {
     "key": "quote",
     "label": "Quote",
     "index": 1,
     "state": "done",
     "is_current": false,
     "is_done": true,
     "is_action_needed": false
    },
    {
     "key": "artwork",
     "label": "Artwork",
     "index": 2,
     "state": "done",
     "is_current": false,
     "is_done": true,
     "is_action_needed": false
    },
    {
     "key": "payment",
     "label": "Payment",
     "index": 3,
     "state": "done",
     "is_current": false,
     "is_done": true,
     "is_action_needed": false
    },
    {
     "key": "production",
     "label": "Production",
     "index": 4,
     "state": "current",
     "is_current": true,
     "is_done": false,
     "is_action_needed": true,
     "substate": "Artwork check"
    },
    {
     "key": "finishing",
     "label": "Finishing",
     "index": 5,
     "state": "upcoming",
     "is_current": false,
     "is_done": false,
     "is_action_needed": false
    },
    {
     "key": "qc",
     "label": "Quality check",
     "index": 6,
     "state": "upcoming",
     "is_current": false,
     "is_done": false,
     "is_action_needed": false
    },
    {
     "key": "delivery",
     "label": "Delivery",
     "index": 7,
     "state": "upcoming",
     "is_current": false,
     "is_done": false,
     "is_action_needed": false
    }
   ],
   "current": {
    "key": "production",
    "index": 4,
    "label": "Production",
    "substate": "Artwork check",
    "state": "current"
   },
   "completed": false,
   "cancelled": false,
   "disputed": false,
   "owner": {
    "role": "printer",
    "label": "Waiting on you"
   },
   "next_action": {
    "code": "advance_production",
    "label": "Artwork checked",
    "target": "/app/printer?assignment=3",
    "actor": "printer"
   },
   "is_action_needed": true,
   "due_at": "2026-12-17T13:00:00+00:00",
   "is_late": false
  },
  "secondary_actions": [
   {
    "code": "message",
    "label": "Message"
   },
   {
    "code": "history",
    "label": "History"
   }
  ],
  "intake_path": "manager",
  "manager": {
   "id": 8,
   "name": "Otieno Manager QA"
  }
 },
 "printerCard4": {
  "id": 4,
  "code": "QR-20261204-0005",
  "title": "Your Print Manager has done the pricing for you. Review the price and delivery date, then accept when you are ready - your money stays safe in escrow until you confirm delivery.",
  "stage": {
   "key": "delivery",
   "label": "Delivery"
  },
  "owner": {
   "role": "none",
   "label": "No action needed"
  },
  "next_action": {
   "code": "none",
   "label": "No action needed",
   "actor": "none",
   "params": {
    "job_id": 4,
    "owner_role": "none"
   }
  },
  "due": {
   "due_date": "2026-12-17T13:00:00Z",
   "stage_sla_hours": "16",
   "time_remaining_minutes": 18219,
   "is_late": false,
   "stage_timestamps": {
    "anchor": "2026-12-04T20:05:58.943203Z",
    "current_stage": "delivery",
    "stages": [
     {
      "stage": "quote_accepted",
      "label": "Quote accepted",
      "owner": "buyer",
      "sla_hours": "4",
      "started_at": "2026-12-04T20:05:58.943203Z",
      "due_at": "2026-12-07T09:00:00Z",
      "is_current": false
     },
     {
      "stage": "artwork_approval",
      "label": "Artwork approval",
      "owner": "manager",
      "sla_hours": "12",
      "started_at": "2026-12-07T09:00:00Z",
      "due_at": "2026-12-08T11:00:00Z",
      "is_current": false
     },
     {
      "stage": "production",
      "label": "Production",
      "owner": "printer",
      "sla_hours": "40",
      "started_at": "2026-12-08T11:00:00Z",
      "due_at": "2026-12-14T11:00:00Z",
      "is_current": false
     },
     {
      "stage": "qc",
      "label": "Quality check",
      "owner": "printer",
      "sla_hours": "8",
      "started_at": "2026-12-14T11:00:00Z",
      "due_at": "2026-12-15T09:00:00Z",
      "is_current": false
     },
     {
      "stage": "delivery",
      "label": "Delivery",
      "owner": "printer",
      "sla_hours": "16",
      "started_at": "2026-12-15T09:00:00Z",
      "due_at": "2026-12-16T15:00:00Z",
      "is_current": true
     }
    ]
   }
  },
  "workflow": {
   "stages": [
    {
     "key": "quote",
     "label": "Quote",
     "index": 1,
     "state": "done",
     "is_current": false,
     "is_done": true,
     "is_action_needed": false
    },
    {
     "key": "artwork",
     "label": "Artwork",
     "index": 2,
     "state": "done",
     "is_current": false,
     "is_done": true,
     "is_action_needed": false
    },
    {
     "key": "payment",
     "label": "Payment",
     "index": 3,
     "state": "done",
     "is_current": false,
     "is_done": true,
     "is_action_needed": false
    },
    {
     "key": "production",
     "label": "Production",
     "index": 4,
     "state": "done",
     "is_current": false,
     "is_done": true,
     "is_action_needed": false
    },
    {
     "key": "finishing",
     "label": "Finishing",
     "index": 5,
     "state": "done",
     "is_current": false,
     "is_done": true,
     "is_action_needed": false
    },
    {
     "key": "qc",
     "label": "Quality check",
     "index": 6,
     "state": "done",
     "is_current": false,
     "is_done": true,
     "is_action_needed": false
    },
    {
     "key": "delivery",
     "label": "Delivery",
     "index": 7,
     "state": "done",
     "is_current": false,
     "is_done": true,
     "is_action_needed": false,
     "substate": "Completed"
    }
   ],
   "current": {
    "key": "delivery",
    "index": 7,
    "label": "Delivery",
    "substate": "Completed",
    "state": "done"
   },
   "completed": true,
   "cancelled": false,
   "disputed": false,
   "owner": {
    "role": "none",
    "label": "none"
   },
   "next_action": {
    "code": "none",
    "label": "No action needed",
    "target": null,
    "actor": "none"
   },
   "is_action_needed": false,
   "due_at": "2026-12-17T13:00:00+00:00",
   "is_late": false
  },
  "secondary_actions": [
   {
    "code": "message",
    "label": "Message"
   },
   {
    "code": "history",
    "label": "History"
   }
  ],
  "intake_path": "manager",
  "manager": {
   "id": 8,
   "name": "Otieno Manager QA"
  }
 },
 "publicTrack3": {
  "code": "QR-20261204-0004",
  "job_status": "Assigned",
  "raw_status": "assigned",
  "current_stage": "production",
  "current_stage_label": "Production",
  "who_has_the_ball": "manager",
  "next_action": "Your manager is running production",
  "due_date": "2026-12-17T13:00:00Z",
  "is_late": false,
  "stages": [
   {
    "key": "quote_accepted",
    "label": "Quote accepted",
    "owner": "buyer",
    "next_action": "Accept the quote and pay into escrow",
    "state": "current",
    "started_at": "2026-12-04T20:01:28.097818Z",
    "due_at": "2026-12-07T09:00:00Z",
    "completed_at": null,
    "is_overdue": false
   },
   {
    "key": "artwork_approval",
    "label": "Artwork approval",
    "owner": "manager",
    "next_action": "Check the artwork and send it to the printer",
    "state": "completed",
    "started_at": "2026-12-07T09:00:00Z",
    "due_at": "2026-12-08T11:00:00Z",
    "completed_at": "2026-12-04T21:08:41.267232Z",
    "is_overdue": false
   },
   {
    "key": "production",
    "label": "Production",
    "owner": "manager",
    "next_action": "Your manager is running production",
    "state": "completed",
    "started_at": "2026-12-08T11:00:00Z",
    "due_at": "2026-12-14T11:00:00Z",
    "completed_at": "2026-12-04T21:08:41.840671Z",
    "is_overdue": false
   },
   {
    "key": "qc",
    "label": "Quality check",
    "owner": "manager",
    "next_action": "Pass the quality check",
    "state": "pending",
    "started_at": "2026-12-14T11:00:00Z",
    "due_at": "2026-12-15T09:00:00Z",
    "completed_at": null,
    "is_overdue": false
   },
   {
    "key": "delivery",
    "label": "Delivery",
    "owner": "manager",
    "next_action": "Your manager is arranging delivery",
    "state": "pending",
    "started_at": "2026-12-15T09:00:00Z",
    "due_at": "2026-12-16T15:00:00Z",
    "completed_at": null,
    "is_overdue": false
   }
  ],
  "dates": {
   "created_at": "2026-12-04T20:02:34.715458Z",
   "accepted_at": "2026-12-04T20:01:28.097818Z",
   "payment_confirmed_at": "2026-12-04T20:02:34.689810Z",
   "dispatched_at": "2026-12-04T21:08:41.267232Z",
   "ready_at": null,
   "delivered_at": null,
   "completed_at": null,
   "due_date": "2026-12-17T13:00:00Z"
  }
 },
 "buyerTrack3": {
  "code": "QR-20261204-0004",
  "from_quote_ref": "QR-20261204-0004",
  "tracking_url": "http://localhost:3000/track/QR-20261204-0004",
  "job_status": "Assigned",
  "raw_status": "assigned",
  "payment_status": "confirmed",
  "payment_state": "paid",
  "timeline": {
   "due_date": "2026-12-17T13:00:00Z",
   "current_stage": "production",
   "is_late": false,
   "lateness_minutes": 0,
   "time_remaining_minutes": 18219,
   "total_allowed_minutes": 4800,
   "total_taken_minutes": 78,
   "stages": [
    {
     "key": "quote_accepted",
     "label": "Quote accepted",
     "owner": "buyer",
     "next_action": "Accept the quote and pay into escrow",
     "sla_hours": "4",
     "started_at": "2026-12-04T20:01:28.097818Z",
     "due_at": "2026-12-07T09:00:00Z",
     "completed_at": null,
     "time_taken_minutes": 78,
     "time_remaining_minutes": 3579,
     "is_overdue": false,
     "state": "current"
    },
    {
     "key": "artwork_approval",
     "label": "Artwork approval",
     "owner": "manager",
     "next_action": "Check the artwork and send it to the printer",
     "sla_hours": "12",
     "started_at": "2026-12-07T09:00:00Z",
     "due_at": "2026-12-08T11:00:00Z",
     "completed_at": "2026-12-04T21:08:41.267232Z",
     "time_taken_minutes": 0,
     "time_remaining_minutes": null,
     "is_overdue": false,
     "state": "completed"
    },
    {
     "key": "production",
     "label": "Production",
     "owner": "manager",
     "next_action": "Your manager is running production",
     "sla_hours": "40",
     "started_at": "2026-12-08T11:00:00Z",
     "due_at": "2026-12-14T11:00:00Z",
     "completed_at": "2026-12-04T21:08:41.840671Z",
     "time_taken_minutes": 0,
     "time_remaining_minutes": null,
     "is_overdue": false,
     "state": "completed"
    },
    {
     "key": "qc",
     "label": "Quality check",
     "owner": "manager",
     "next_action": "Pass the quality check",
     "sla_hours": "8",
     "started_at": "2026-12-14T11:00:00Z",
     "due_at": "2026-12-15T09:00:00Z",
     "completed_at": null,
     "time_taken_minutes": 0,
     "time_remaining_minutes": 15099,
     "is_overdue": false,
     "state": "pending"
    },
    {
     "key": "delivery",
     "label": "Delivery",
     "owner": "manager",
     "next_action": "Your manager is arranging delivery",
     "sla_hours": "16",
     "started_at": "2026-12-15T09:00:00Z",
     "due_at": "2026-12-16T15:00:00Z",
     "completed_at": null,
     "time_taken_minutes": 0,
     "time_remaining_minutes": 16899,
     "is_overdue": false,
     "state": "pending"
    }
   ]
  },
  "timing": {
   "due_date": "2026-12-17T13:00:00Z",
   "current_stage": "production",
   "stage_label": "Production",
   "stage_owner": "manager",
   "next_action": "Your manager is running production",
   "stage_sla_hours": "40",
   "time_remaining_minutes": 18219,
   "is_late": false,
   "due_date_updated": false,
   "due_date_updated_old": null,
   "due_date_updated_new": null,
   "due_date_acknowledged_at": null
  },
  "next_step": {
   "current_stage": "assigned",
   "stage_label": "Assigned",
   "canonical_stage": "artwork_approval",
   "canonical_stage_label": "Artwork approval",
   "owner_role": "manager",
   "is_mine": false,
   "next_action": {
    "key": "none",
    "label": "Your manager is running production",
    "target": null,
    "actor": "manager",
    "params": {
     "job_id": 3,
     "owner_role": "manager"
    }
   },
   "due_at": "2026-12-17T13:00:00Z",
   "waiting_since": "2026-12-04T21:08:41.799390Z",
   "overdue_level": "none",
   "payment_confirmed": false,
   "artwork_satisfied": true,
   "artwork_confirmation_state": "not_required",
   "headline": "Your manager is running production",
   "explanation": "This step is waiting.",
   "reassurance": "No payment here \u2014 your money stays in escrow until you confirm delivery",
   "waiting_label": "Waiting on your manager",
   "phase": "production",
   "completed": false
  }
 },
 "managerTrack3": {
  "code": "QR-20261204-0004",
  "from_quote_ref": "QR-20261204-0004",
  "tracking_url": "http://localhost:3000/track/QR-20261204-0004",
  "job_status": "Assigned",
  "raw_status": "assigned",
  "payment_status": "confirmed",
  "payment_state": "paid",
  "timeline": {
   "due_date": "2026-12-17T13:00:00Z",
   "current_stage": "production",
   "is_late": false,
   "lateness_minutes": 0,
   "time_remaining_minutes": 18219,
   "total_allowed_minutes": 4800,
   "total_taken_minutes": 78,
   "stages": [
    {
     "key": "quote_accepted",
     "label": "Quote accepted",
     "owner": "buyer",
     "next_action": "Accept the quote and pay into escrow",
     "sla_hours": "4",
     "started_at": "2026-12-04T20:01:28.097818Z",
     "due_at": "2026-12-07T09:00:00Z",
     "completed_at": null,
     "time_taken_minutes": 78,
     "time_remaining_minutes": 3579,
     "is_overdue": false,
     "state": "current"
    },
    {
     "key": "artwork_approval",
     "label": "Artwork approval",
     "owner": "manager",
     "next_action": "Check the artwork and send it to the printer",
     "sla_hours": "12",
     "started_at": "2026-12-07T09:00:00Z",
     "due_at": "2026-12-08T11:00:00Z",
     "completed_at": "2026-12-04T21:08:41.267232Z",
     "time_taken_minutes": 0,
     "time_remaining_minutes": null,
     "is_overdue": false,
     "state": "completed"
    },
    {
     "key": "production",
     "label": "Production",
     "owner": "printer",
     "next_action": "Print the job",
     "sla_hours": "40",
     "started_at": "2026-12-08T11:00:00Z",
     "due_at": "2026-12-14T11:00:00Z",
     "completed_at": "2026-12-04T21:08:41.840671Z",
     "time_taken_minutes": 0,
     "time_remaining_minutes": null,
     "is_overdue": false,
     "state": "completed"
    },
    {
     "key": "qc",
     "label": "Quality check",
     "owner": "printer",
     "next_action": "Pass the quality check",
     "sla_hours": "8",
     "started_at": "2026-12-14T11:00:00Z",
     "due_at": "2026-12-15T09:00:00Z",
     "completed_at": null,
     "time_taken_minutes": 0,
     "time_remaining_minutes": 15099,
     "is_overdue": false,
     "state": "pending"
    },
    {
     "key": "delivery",
     "label": "Delivery",
     "owner": "printer",
     "next_action": "Deliver or hand off the job",
     "sla_hours": "16",
     "started_at": "2026-12-15T09:00:00Z",
     "due_at": "2026-12-16T15:00:00Z",
     "completed_at": null,
     "time_taken_minutes": 0,
     "time_remaining_minutes": 16899,
     "is_overdue": false,
     "state": "pending"
    }
   ]
  },
  "timing": {
   "due_date": "2026-12-17T13:00:00Z",
   "current_stage": "production",
   "stage_label": "Production",
   "stage_owner": "printer",
   "next_action": "Print the job",
   "stage_sla_hours": "40",
   "time_remaining_minutes": 18219,
   "is_late": false,
   "lateness_minutes": 0,
   "revision_count": 0,
   "stage_timestamps": {
    "anchor": "2026-12-04T20:01:28.097818Z",
    "current_stage": "production",
    "stages": [
     {
      "stage": "quote_accepted",
      "label": "Quote accepted",
      "owner": "buyer",
      "sla_hours": "4",
      "started_at": "2026-12-04T20:01:28.097818Z",
      "due_at": "2026-12-07T09:00:00Z",
      "is_current": false
     },
     {
      "stage": "artwork_approval",
      "label": "Artwork approval",
      "owner": "manager",
      "sla_hours": "12",
      "started_at": "2026-12-07T09:00:00Z",
      "due_at": "2026-12-08T11:00:00Z",
      "is_current": false
     },
     {
      "stage": "production",
      "label": "Production",
      "owner": "printer",
      "sla_hours": "40",
      "started_at": "2026-12-08T11:00:00Z",
      "due_at": "2026-12-14T11:00:00Z",
      "is_current": true
     },
     {
      "stage": "qc",
      "label": "Quality check",
      "owner": "printer",
      "sla_hours": "8",
      "started_at": "2026-12-14T11:00:00Z",
      "due_at": "2026-12-15T09:00:00Z",
      "is_current": false
     },
     {
      "stage": "delivery",
      "label": "Delivery",
      "owner": "printer",
      "sla_hours": "16",
      "started_at": "2026-12-15T09:00:00Z",
      "due_at": "2026-12-16T15:00:00Z",
      "is_current": false
     }
    ]
   },
   "due_date_updated": false,
   "due_date_updated_old": null,
   "due_date_updated_new": null,
   "due_date_acknowledged_at": null
  },
  "assigned_shop_name": "Kamau Quick Prints",
  "next_step": {
   "current_stage": "assigned",
   "stage_label": "Assigned",
   "canonical_stage": "artwork_approval",
   "canonical_stage_label": "Artwork approval",
   "owner_role": "printer",
   "is_mine": false,
   "next_action": {
    "key": "none",
    "label": "Waiting on the printer",
    "target": null,
    "actor": "printer",
    "params": {
     "job_id": 3,
     "owner_role": "printer"
    }
   },
   "due_at": "2026-12-17T13:00:00Z",
   "waiting_since": "2026-12-04T21:08:41.799390Z",
   "overdue_level": "none",
   "payment_confirmed": false,
   "artwork_satisfied": true,
   "artwork_confirmation_state": "not_required",
   "headline": "Waiting on the printer",
   "explanation": "This step is waiting.",
   "reassurance": "Every step is timestamped and visible to the job's parties",
   "waiting_label": "Waiting on the printer",
   "phase": "production",
   "completed": false
  },
  "client_name": "Wanjiku QA"
 },
 "printerTrack3": {
  "code": "QR-20261204-0004",
  "from_quote_ref": "QR-20261204-0004",
  "tracking_url": "http://localhost:3000/track/QR-20261204-0004",
  "job_status": "Assigned",
  "raw_status": "assigned",
  "payment_status": "confirmed",
  "payment_state": "paid",
  "timeline": {
   "due_date": "2026-12-17T13:00:00Z",
   "current_stage": "production",
   "is_late": false,
   "lateness_minutes": 0,
   "time_remaining_minutes": 18219,
   "total_allowed_minutes": 4800,
   "total_taken_minutes": 78,
   "stages": [
    {
     "key": "quote_accepted",
     "label": "Quote accepted",
     "owner": "buyer",
     "next_action": "Accept the quote and pay into escrow",
     "sla_hours": "4",
     "started_at": "2026-12-04T20:01:28.097818Z",
     "due_at": "2026-12-07T09:00:00Z",
     "completed_at": null,
     "time_taken_minutes": 78,
     "time_remaining_minutes": 3579,
     "is_overdue": false,
     "state": "current"
    },
    {
     "key": "artwork_approval",
     "label": "Artwork approval",
     "owner": "manager",
     "next_action": "Check the artwork and send it to the printer",
     "sla_hours": "12",
     "started_at": "2026-12-07T09:00:00Z",
     "due_at": "2026-12-08T11:00:00Z",
     "completed_at": "2026-12-04T21:08:41.267232Z",
     "time_taken_minutes": 0,
     "time_remaining_minutes": null,
     "is_overdue": false,
     "state": "completed"
    },
    {
     "key": "production",
     "label": "Production",
     "owner": "printer",
     "next_action": "Print the job",
     "sla_hours": "40",
     "started_at": "2026-12-08T11:00:00Z",
     "due_at": "2026-12-14T11:00:00Z",
     "completed_at": "2026-12-04T21:08:41.840671Z",
     "time_taken_minutes": 0,
     "time_remaining_minutes": null,
     "is_overdue": false,
     "state": "completed"
    },
    {
     "key": "qc",
     "label": "Quality check",
     "owner": "printer",
     "next_action": "Pass the quality check",
     "sla_hours": "8",
     "started_at": "2026-12-14T11:00:00Z",
     "due_at": "2026-12-15T09:00:00Z",
     "completed_at": null,
     "time_taken_minutes": 0,
     "time_remaining_minutes": 15099,
     "is_overdue": false,
     "state": "pending"
    },
    {
     "key": "delivery",
     "label": "Delivery",
     "owner": "printer",
     "next_action": "Deliver or hand off the job",
     "sla_hours": "16",
     "started_at": "2026-12-15T09:00:00Z",
     "due_at": "2026-12-16T15:00:00Z",
     "completed_at": null,
     "time_taken_minutes": 0,
     "time_remaining_minutes": 16899,
     "is_overdue": false,
     "state": "pending"
    }
   ]
  },
  "timing": {
   "due_date": "2026-12-17T13:00:00Z",
   "current_stage": "production",
   "stage_label": "Production",
   "stage_owner": "printer",
   "next_action": "Print the job",
   "stage_sla_hours": "40",
   "time_remaining_minutes": 18219,
   "is_late": false,
   "stage_timestamps": {
    "anchor": "2026-12-04T20:01:28.097818Z",
    "current_stage": "production",
    "stages": [
     {
      "stage": "quote_accepted",
      "label": "Quote accepted",
      "owner": "buyer",
      "sla_hours": "4",
      "started_at": "2026-12-04T20:01:28.097818Z",
      "due_at": "2026-12-07T09:00:00Z",
      "is_current": false
     },
     {
      "stage": "artwork_approval",
      "label": "Artwork approval",
      "owner": "manager",
      "sla_hours": "12",
      "started_at": "2026-12-07T09:00:00Z",
      "due_at": "2026-12-08T11:00:00Z",
      "is_current": false
     },
     {
      "stage": "production",
      "label": "Production",
      "owner": "printer",
      "sla_hours": "40",
      "started_at": "2026-12-08T11:00:00Z",
      "due_at": "2026-12-14T11:00:00Z",
      "is_current": true
     },
     {
      "stage": "qc",
      "label": "Quality check",
      "owner": "printer",
      "sla_hours": "8",
      "started_at": "2026-12-14T11:00:00Z",
      "due_at": "2026-12-15T09:00:00Z",
      "is_current": false
     },
     {
      "stage": "delivery",
      "label": "Delivery",
      "owner": "printer",
      "sla_hours": "16",
      "started_at": "2026-12-15T09:00:00Z",
      "due_at": "2026-12-16T15:00:00Z",
      "is_current": false
     }
    ]
   }
  },
  "assigned_shop_name": "Kamau Quick Prints",
  "next_step": {
   "current_stage": "assigned",
   "stage_label": "Assigned",
   "canonical_stage": "artwork_approval",
   "canonical_stage_label": "Artwork approval",
   "owner_role": "printer",
   "is_mine": true,
   "next_action": {
    "key": "advance_production",
    "label": "Artwork checked",
    "target": "/app/printer?assignment=3",
    "actor": "printer",
    "params": {
     "job_id": 3,
     "assignment_id": 3,
     "owner_role": "printer"
    }
   },
   "due_at": "2026-12-17T13:00:00Z",
   "waiting_since": "2026-12-04T21:08:41.799390Z",
   "overdue_level": "none",
   "payment_confirmed": false,
   "artwork_satisfied": true,
   "artwork_confirmation_state": "not_required",
   "headline": "Artwork checked",
   "explanation": "Mark the next production stage as complete.",
   "reassurance": "Every step is timestamped and visible to the job's parties",
   "waiting_label": "Waiting on you",
   "phase": "production",
   "completed": false
  }
 },
 "publicTrack4": {
  "code": "QR-20261204-0005",
  "job_status": "Completed",
  "raw_status": "completed",
  "current_stage": "delivery",
  "current_stage_label": "Delivery",
  "who_has_the_ball": "manager",
  "next_action": "Your manager is arranging delivery",
  "due_date": "2026-12-17T13:00:00Z",
  "is_late": false,
  "stages": [
   {
    "key": "quote_accepted",
    "label": "Quote accepted",
    "owner": "buyer",
    "next_action": "Accept the quote and pay into escrow",
    "state": "current",
    "started_at": "2026-12-04T20:05:58.943203Z",
    "due_at": "2026-12-07T09:00:00Z",
    "completed_at": null,
    "is_overdue": false
   },
   {
    "key": "artwork_approval",
    "label": "Artwork approval",
    "owner": "manager",
    "next_action": "Check the artwork and send it to the printer",
    "state": "completed",
    "started_at": "2026-12-07T09:00:00Z",
    "due_at": "2026-12-08T11:00:00Z",
    "completed_at": "2026-12-04T20:54:39.423500Z",
    "is_overdue": false
   },
   {
    "key": "production",
    "label": "Production",
    "owner": "manager",
    "next_action": "Your manager is running production",
    "state": "completed",
    "started_at": "2026-12-08T11:00:00Z",
    "due_at": "2026-12-14T11:00:00Z",
    "completed_at": "2026-12-04T20:54:40.620578Z",
    "is_overdue": false
   },
   {
    "key": "qc",
    "label": "Quality check",
    "owner": "manager",
    "next_action": "Pass the quality check",
    "state": "completed",
    "started_at": "2026-12-14T11:00:00Z",
    "due_at": "2026-12-15T09:00:00Z",
    "completed_at": "2026-12-04T20:56:41.107223Z",
    "is_overdue": false
   },
   {
    "key": "delivery",
    "label": "Delivery",
    "owner": "manager",
    "next_action": "Your manager is arranging delivery",
    "state": "completed",
    "started_at": "2026-12-15T09:00:00Z",
    "due_at": "2026-12-16T15:00:00Z",
    "completed_at": "2026-12-04T20:56:43.674277Z",
    "is_overdue": false
   }
  ],
  "dates": {
   "created_at": "2026-12-04T20:06:20.205445Z",
   "accepted_at": "2026-12-04T20:05:58.943203Z",
   "payment_confirmed_at": "2026-12-04T20:06:20.178688Z",
   "dispatched_at": "2026-12-04T20:54:27.667040Z",
   "ready_at": "2026-12-04T20:56:43.710578Z",
   "delivered_at": "2026-12-04T20:57:39.859916Z",
   "completed_at": "2026-12-04T20:57:59.995986Z",
   "due_date": "2026-12-17T13:00:00Z"
  }
 },
 "buyerTrack4": {
  "code": "QR-20261204-0005",
  "from_quote_ref": "QR-20261204-0005",
  "tracking_url": "http://localhost:3000/track/QR-20261204-0005",
  "job_status": "Completed",
  "raw_status": "completed",
  "payment_status": "confirmed",
  "payment_state": "paid",
  "timeline": {
   "due_date": "2026-12-17T13:00:00Z",
   "current_stage": "delivery",
   "is_late": false,
   "lateness_minutes": 0,
   "time_remaining_minutes": 18219,
   "total_allowed_minutes": 4800,
   "total_taken_minutes": 74,
   "stages": [
    {
     "key": "quote_accepted",
     "label": "Quote accepted",
     "owner": "buyer",
     "next_action": "Accept the quote and pay into escrow",
     "sla_hours": "4",
     "started_at": "2026-12-04T20:05:58.943203Z",
     "due_at": "2026-12-07T09:00:00Z",
     "completed_at": null,
     "time_taken_minutes": 74,
     "time_remaining_minutes": 3579,
     "is_overdue": false,
     "state": "current"
    },
    {
     "key": "artwork_approval",
     "label": "Artwork approval",
     "owner": "manager",
     "next_action": "Check the artwork and send it to the printer",
     "sla_hours": "12",
     "started_at": "2026-12-07T09:00:00Z",
     "due_at": "2026-12-08T11:00:00Z",
     "completed_at": "2026-12-04T20:54:39.423500Z",
     "time_taken_minutes": 0,
     "time_remaining_minutes": null,
     "is_overdue": false,
     "state": "completed"
    },
    {
     "key": "production",
     "label": "Production",
     "owner": "manager",
     "next_action": "Your manager is running production",
     "sla_hours": "40",
     "started_at": "2026-12-08T11:00:00Z",
     "due_at": "2026-12-14T11:00:00Z",
     "completed_at": "2026-12-04T20:54:40.620578Z",
     "time_taken_minutes": 0,
     "time_remaining_minutes": null,
     "is_overdue": false,
     "state": "completed"
    },
    {
     "key": "qc",
     "label": "Quality check",
     "owner": "manager",
     "next_action": "Pass the quality check",
     "sla_hours": "8",
     "started_at": "2026-12-14T11:00:00Z",
     "due_at": "2026-12-15T09:00:00Z",
     "completed_at": "2026-12-04T20:56:41.107223Z",
     "time_taken_minutes": 0,
     "time_remaining_minutes": null,
     "is_overdue": false,
     "state": "completed"
    },
    {
     "key": "delivery",
     "label": "Delivery",
     "owner": "manager",
     "next_action": "Your manager is arranging delivery",
     "sla_hours": "16",
     "started_at": "2026-12-15T09:00:00Z",
     "due_at": "2026-12-16T15:00:00Z",
     "completed_at": "2026-12-04T20:56:43.674277Z",
     "time_taken_minutes": 0,
     "time_remaining_minutes": null,
     "is_overdue": false,
     "state": "completed"
    }
   ]
  },
  "timing": {
   "due_date": "2026-12-17T13:00:00Z",
   "current_stage": "delivery",
   "stage_label": "Delivery",
   "stage_owner": "manager",
   "next_action": "Your manager is arranging delivery",
   "stage_sla_hours": "16",
   "time_remaining_minutes": 18219,
   "is_late": false,
   "due_date_updated": false,
   "due_date_updated_old": null,
   "due_date_updated_new": null,
   "due_date_acknowledged_at": null
  },
  "next_step": {
   "current_stage": "completed",
   "stage_label": "Completed",
   "canonical_stage": "delivery",
   "canonical_stage_label": "Delivery",
   "owner_role": "none",
   "is_mine": false,
   "next_action": {
    "key": "none",
    "label": "No action needed",
    "target": null,
    "actor": "none",
    "params": {
     "job_id": 4,
     "owner_role": "none"
    }
   },
   "due_at": "2026-12-17T13:00:00Z",
   "waiting_since": "2026-12-04T20:58:00.005334Z",
   "overdue_level": "none",
   "payment_confirmed": false,
   "artwork_satisfied": true,
   "artwork_confirmation_state": "not_required",
   "headline": "Your job is complete.",
   "explanation": "Payout released per the escrow rules.",
   "reassurance": "No payment here \u2014 your money stays in escrow until you confirm delivery",
   "waiting_label": null,
   "phase": "outcome",
   "completed": true
  }
 },
 "managerTrack4": {
  "code": "QR-20261204-0005",
  "from_quote_ref": "QR-20261204-0005",
  "tracking_url": "http://localhost:3000/track/QR-20261204-0005",
  "job_status": "Completed",
  "raw_status": "completed",
  "payment_status": "confirmed",
  "payment_state": "paid",
  "timeline": {
   "due_date": "2026-12-17T13:00:00Z",
   "current_stage": "delivery",
   "is_late": false,
   "lateness_minutes": 0,
   "time_remaining_minutes": 18219,
   "total_allowed_minutes": 4800,
   "total_taken_minutes": 74,
   "stages": [
    {
     "key": "quote_accepted",
     "label": "Quote accepted",
     "owner": "buyer",
     "next_action": "Accept the quote and pay into escrow",
     "sla_hours": "4",
     "started_at": "2026-12-04T20:05:58.943203Z",
     "due_at": "2026-12-07T09:00:00Z",
     "completed_at": null,
     "time_taken_minutes": 74,
     "time_remaining_minutes": 3579,
     "is_overdue": false,
     "state": "current"
    },
    {
     "key": "artwork_approval",
     "label": "Artwork approval",
     "owner": "manager",
     "next_action": "Check the artwork and send it to the printer",
     "sla_hours": "12",
     "started_at": "2026-12-07T09:00:00Z",
     "due_at": "2026-12-08T11:00:00Z",
     "completed_at": "2026-12-04T20:54:39.423500Z",
     "time_taken_minutes": 0,
     "time_remaining_minutes": null,
     "is_overdue": false,
     "state": "completed"
    },
    {
     "key": "production",
     "label": "Production",
     "owner": "printer",
     "next_action": "Print the job",
     "sla_hours": "40",
     "started_at": "2026-12-08T11:00:00Z",
     "due_at": "2026-12-14T11:00:00Z",
     "completed_at": "2026-12-04T20:54:40.620578Z",
     "time_taken_minutes": 0,
     "time_remaining_minutes": null,
     "is_overdue": false,
     "state": "completed"
    },
    {
     "key": "qc",
     "label": "Quality check",
     "owner": "printer",
     "next_action": "Pass the quality check",
     "sla_hours": "8",
     "started_at": "2026-12-14T11:00:00Z",
     "due_at": "2026-12-15T09:00:00Z",
     "completed_at": "2026-12-04T20:56:41.107223Z",
     "time_taken_minutes": 0,
     "time_remaining_minutes": null,
     "is_overdue": false,
     "state": "completed"
    },
    {
     "key": "delivery",
     "label": "Delivery",
     "owner": "printer",
     "next_action": "Deliver or hand off the job",
     "sla_hours": "16",
     "started_at": "2026-12-15T09:00:00Z",
     "due_at": "2026-12-16T15:00:00Z",
     "completed_at": "2026-12-04T20:56:43.674277Z",
     "time_taken_minutes": 0,
     "time_remaining_minutes": null,
     "is_overdue": false,
     "state": "completed"
    }
   ]
  },
  "timing": {
   "due_date": "2026-12-17T13:00:00Z",
   "current_stage": "delivery",
   "stage_label": "Delivery",
   "stage_owner": "printer",
   "next_action": "Deliver or hand off the job",
   "stage_sla_hours": "16",
   "time_remaining_minutes": 18219,
   "is_late": false,
   "lateness_minutes": 0,
   "revision_count": 0,
   "stage_timestamps": {
    "anchor": "2026-12-04T20:05:58.943203Z",
    "current_stage": "delivery",
    "stages": [
     {
      "stage": "quote_accepted",
      "label": "Quote accepted",
      "owner": "buyer",
      "sla_hours": "4",
      "started_at": "2026-12-04T20:05:58.943203Z",
      "due_at": "2026-12-07T09:00:00Z",
      "is_current": false
     },
     {
      "stage": "artwork_approval",
      "label": "Artwork approval",
      "owner": "manager",
      "sla_hours": "12",
      "started_at": "2026-12-07T09:00:00Z",
      "due_at": "2026-12-08T11:00:00Z",
      "is_current": false
     },
     {
      "stage": "production",
      "label": "Production",
      "owner": "printer",
      "sla_hours": "40",
      "started_at": "2026-12-08T11:00:00Z",
      "due_at": "2026-12-14T11:00:00Z",
      "is_current": false
     },
     {
      "stage": "qc",
      "label": "Quality check",
      "owner": "printer",
      "sla_hours": "8",
      "started_at": "2026-12-14T11:00:00Z",
      "due_at": "2026-12-15T09:00:00Z",
      "is_current": false
     },
     {
      "stage": "delivery",
      "label": "Delivery",
      "owner": "printer",
      "sla_hours": "16",
      "started_at": "2026-12-15T09:00:00Z",
      "due_at": "2026-12-16T15:00:00Z",
      "is_current": true
     }
    ]
   },
   "due_date_updated": false,
   "due_date_updated_old": null,
   "due_date_updated_new": null,
   "due_date_acknowledged_at": null
  },
  "assigned_shop_name": "Kamau Quick Prints",
  "next_step": {
   "current_stage": "completed",
   "stage_label": "Completed",
   "canonical_stage": "delivery",
   "canonical_stage_label": "Delivery",
   "owner_role": "none",
   "is_mine": false,
   "next_action": {
    "key": "none",
    "label": "No action needed",
    "target": null,
    "actor": "none",
    "params": {
     "job_id": 4,
     "owner_role": "none"
    }
   },
   "due_at": "2026-12-17T13:00:00Z",
   "waiting_since": "2026-12-04T20:58:00.005334Z",
   "overdue_level": "none",
   "payment_confirmed": false,
   "artwork_satisfied": true,
   "artwork_confirmation_state": "not_required",
   "headline": "Job completed",
   "explanation": "Payout released per the escrow rules.",
   "reassurance": "Every step is timestamped and visible to the job's parties",
   "waiting_label": null,
   "phase": "outcome",
   "completed": true
  },
  "client_name": "Wanjiku QA"
 },
 "printerTrack4": {
  "code": "QR-20261204-0005",
  "from_quote_ref": "QR-20261204-0005",
  "tracking_url": "http://localhost:3000/track/QR-20261204-0005",
  "job_status": "Completed",
  "raw_status": "completed",
  "payment_status": "confirmed",
  "payment_state": "paid",
  "timeline": {
   "due_date": "2026-12-17T13:00:00Z",
   "current_stage": "delivery",
   "is_late": false,
   "lateness_minutes": 0,
   "time_remaining_minutes": 18219,
   "total_allowed_minutes": 4800,
   "total_taken_minutes": 74,
   "stages": [
    {
     "key": "quote_accepted",
     "label": "Quote accepted",
     "owner": "buyer",
     "next_action": "Accept the quote and pay into escrow",
     "sla_hours": "4",
     "started_at": "2026-12-04T20:05:58.943203Z",
     "due_at": "2026-12-07T09:00:00Z",
     "completed_at": null,
     "time_taken_minutes": 74,
     "time_remaining_minutes": 3579,
     "is_overdue": false,
     "state": "current"
    },
    {
     "key": "artwork_approval",
     "label": "Artwork approval",
     "owner": "manager",
     "next_action": "Check the artwork and send it to the printer",
     "sla_hours": "12",
     "started_at": "2026-12-07T09:00:00Z",
     "due_at": "2026-12-08T11:00:00Z",
     "completed_at": "2026-12-04T20:54:39.423500Z",
     "time_taken_minutes": 0,
     "time_remaining_minutes": null,
     "is_overdue": false,
     "state": "completed"
    },
    {
     "key": "production",
     "label": "Production",
     "owner": "printer",
     "next_action": "Print the job",
     "sla_hours": "40",
     "started_at": "2026-12-08T11:00:00Z",
     "due_at": "2026-12-14T11:00:00Z",
     "completed_at": "2026-12-04T20:54:40.620578Z",
     "time_taken_minutes": 0,
     "time_remaining_minutes": null,
     "is_overdue": false,
     "state": "completed"
    },
    {
     "key": "qc",
     "label": "Quality check",
     "owner": "printer",
     "next_action": "Pass the quality check",
     "sla_hours": "8",
     "started_at": "2026-12-14T11:00:00Z",
     "due_at": "2026-12-15T09:00:00Z",
     "completed_at": "2026-12-04T20:56:41.107223Z",
     "time_taken_minutes": 0,
     "time_remaining_minutes": null,
     "is_overdue": false,
     "state": "completed"
    },
    {
     "key": "delivery",
     "label": "Delivery",
     "owner": "printer",
     "next_action": "Deliver or hand off the job",
     "sla_hours": "16",
     "started_at": "2026-12-15T09:00:00Z",
     "due_at": "2026-12-16T15:00:00Z",
     "completed_at": "2026-12-04T20:56:43.674277Z",
     "time_taken_minutes": 0,
     "time_remaining_minutes": null,
     "is_overdue": false,
     "state": "completed"
    }
   ]
  },
  "timing": {
   "due_date": "2026-12-17T13:00:00Z",
   "current_stage": "delivery",
   "stage_label": "Delivery",
   "stage_owner": "printer",
   "next_action": "Deliver or hand off the job",
   "stage_sla_hours": "16",
   "time_remaining_minutes": 18219,
   "is_late": false,
   "stage_timestamps": {
    "anchor": "2026-12-04T20:05:58.943203Z",
    "current_stage": "delivery",
    "stages": [
     {
      "stage": "quote_accepted",
      "label": "Quote accepted",
      "owner": "buyer",
      "sla_hours": "4",
      "started_at": "2026-12-04T20:05:58.943203Z",
      "due_at": "2026-12-07T09:00:00Z",
      "is_current": false
     },
     {
      "stage": "artwork_approval",
      "label": "Artwork approval",
      "owner": "manager",
      "sla_hours": "12",
      "started_at": "2026-12-07T09:00:00Z",
      "due_at": "2026-12-08T11:00:00Z",
      "is_current": false
     },
     {
      "stage": "production",
      "label": "Production",
      "owner": "printer",
      "sla_hours": "40",
      "started_at": "2026-12-08T11:00:00Z",
      "due_at": "2026-12-14T11:00:00Z",
      "is_current": false
     },
     {
      "stage": "qc",
      "label": "Quality check",
      "owner": "printer",
      "sla_hours": "8",
      "started_at": "2026-12-14T11:00:00Z",
      "due_at": "2026-12-15T09:00:00Z",
      "is_current": false
     },
     {
      "stage": "delivery",
      "label": "Delivery",
      "owner": "printer",
      "sla_hours": "16",
      "started_at": "2026-12-15T09:00:00Z",
      "due_at": "2026-12-16T15:00:00Z",
      "is_current": true
     }
    ]
   }
  },
  "assigned_shop_name": "Kamau Quick Prints",
  "next_step": {
   "current_stage": "completed",
   "stage_label": "Completed",
   "canonical_stage": "delivery",
   "canonical_stage_label": "Delivery",
   "owner_role": "none",
   "is_mine": false,
   "next_action": {
    "key": "none",
    "label": "No action needed",
    "target": null,
    "actor": "none",
    "params": {
     "job_id": 4,
     "owner_role": "none"
    }
   },
   "due_at": "2026-12-17T13:00:00Z",
   "waiting_since": "2026-12-04T20:58:00.005334Z",
   "overdue_level": "none",
   "payment_confirmed": false,
   "artwork_satisfied": true,
   "artwork_confirmation_state": "not_required",
   "headline": "Job completed",
   "explanation": "Payout released per the escrow rules.",
   "reassurance": "Every step is timestamped and visible to the job's parties",
   "waiting_label": null,
   "phase": "outcome",
   "completed": true
  }
 },
 "managerSettlement3": {
  "managed_job_id": 3,
  "status": "pending_completion",
  "payout_status": "pending_completion",
  "payout_status_label": "Pending completion",
  "disbursement": "manual",
  "automatic_disbursement_available": false,
  "requires_manual_transfer": true,
  "payout_failures": [],
  "disbursed": false,
  "payout_disbursed": false,
  "role": "manager",
  "expected_manager_payout": "220.00",
  "broker_payout": "220.00",
  "printy_fee": "146.00",
  "message": "Expected payout. This amount is not yet disbursed and still requires a manual transfer (Printy has no automatic payout provider)."
 },
 "managerSettlement4": {
  "managed_job_id": 4,
  "status": "manual_payout_pending",
  "payout_status": "manual_payout_pending",
  "payout_status_label": "Manual payout pending",
  "disbursement": "manual",
  "automatic_disbursement_available": false,
  "requires_manual_transfer": true,
  "payout_failures": [],
  "disbursed": false,
  "payout_disbursed": false,
  "role": "manager",
  "expected_manager_payout": "220.00",
  "broker_payout": "220.00",
  "printy_fee": "146.00",
  "message": "Expected payout. This amount is not yet disbursed and still requires a manual transfer (Printy has no automatic payout provider)."
 },
 "managerDetail3": {
  "job": {
   "id": 3,
   "code": "QR-20261204-0004",
   "reference": "MJ-20261204-0004",
   "job_reference": "MJ-20261204-0004",
   "quote_reference": "Q-20261204-0005",
   "quote_request_reference": "QR-20261204-0004",
   "tracking_reference": "MJ-20261204-0004",
   "production_assignment_reference": "PA-0003",
   "status": "assigned",
   "assignment_status": "assigned",
   "section": "in_progress",
   "needs_attention": false,
   "muted": false,
   "next_step": {
    "current_stage": "assigned",
    "stage_label": "Assigned",
    "canonical_stage": "artwork_approval",
    "canonical_stage_label": "Artwork approval",
    "owner_role": "printer",
    "is_mine": false,
    "next_action": {
     "key": "none",
     "label": "Waiting on the printer",
     "target": null,
     "actor": "printer",
     "params": {
      "job_id": 3,
      "owner_role": "printer"
     }
    },
    "due_at": "2026-12-17T13:00:00Z",
    "waiting_since": "2026-12-04T21:08:41.799390Z",
    "overdue_level": "none",
    "payment_confirmed": false,
    "artwork_satisfied": true,
    "artwork_confirmation_state": "not_required",
    "headline": "Waiting on the printer",
    "explanation": "This step is waiting.",
    "reassurance": "Every step is timestamped and visible to the job's parties",
    "waiting_label": "Waiting on the printer",
    "phase": "production",
    "completed": false
   },
   "workflow": {
    "stages": [
     {
      "key": "quote",
      "label": "Quote",
      "index": 1,
      "state": "done",
      "is_current": false,
      "is_done": true,
      "is_action_needed": false
     },
     {
      "key": "artwork",
      "label": "Artwork",
      "index": 2,
      "state": "done",
      "is_current": false,
      "is_done": true,
      "is_action_needed": false
     },
     {
      "key": "payment",
      "label": "Payment",
      "index": 3,
      "state": "done",
      "is_current": false,
      "is_done": true,
      "is_action_needed": false
     },
     {
      "key": "production",
      "label": "Production",
      "index": 4,
      "state": "current",
      "is_current": true,
      "is_done": false,
      "is_action_needed": false,
      "substate": "Artwork check"
     },
     {
      "key": "finishing",
      "label": "Finishing",
      "index": 5,
      "state": "upcoming",
      "is_current": false,
      "is_done": false,
      "is_action_needed": false
     },
     {
      "key": "qc",
      "label": "Quality check",
      "index": 6,
      "state": "upcoming",
      "is_current": false,
      "is_done": false,
      "is_action_needed": false
     },
     {
      "key": "delivery",
      "label": "Delivery",
      "index": 7,
      "state": "upcoming",
      "is_current": false,
      "is_done": false,
      "is_action_needed": false
     }
    ],
    "current": {
     "key": "production",
     "index": 4,
     "label": "Production",
     "substate": "Artwork check",
     "state": "current"
    },
    "completed": false,
    "cancelled": false,
    "disputed": false,
    "owner": {
     "role": "printer",
     "label": "Waiting on the printer"
    },
    "next_action": {
     "code": "none",
     "label": "Waiting on the printer",
     "target": null,
     "actor": "printer"
    },
    "is_action_needed": false,
    "due_at": "2026-12-17T13:00:00+00:00",
    "is_late": false
   },
   "timing": {
    "due_date": "2026-12-17T13:00:00Z",
    "current_stage": "production",
    "stage_label": "Production",
    "stage_owner": "printer",
    "next_action": "Print the job",
    "stage_sla_hours": "40",
    "time_remaining_minutes": 18219,
    "is_late": false,
    "lateness_minutes": 0,
    "revision_count": 0,
    "stage_timestamps": {
     "anchor": "2026-12-04T20:01:28.097818Z",
     "current_stage": "production",
     "stages": [
      {
       "stage": "quote_accepted",
       "label": "Quote accepted",
       "owner": "buyer",
       "sla_hours": "4",
       "started_at": "2026-12-04T20:01:28.097818Z",
       "due_at": "2026-12-07T09:00:00Z",
       "is_current": false
      },
      {
       "stage": "artwork_approval",
       "label": "Artwork approval",
       "owner": "manager",
       "sla_hours": "12",
       "started_at": "2026-12-07T09:00:00Z",
       "due_at": "2026-12-08T11:00:00Z",
       "is_current": false
      },
      {
       "stage": "production",
       "label": "Production",
       "owner": "printer",
       "sla_hours": "40",
       "started_at": "2026-12-08T11:00:00Z",
       "due_at": "2026-12-14T11:00:00Z",
       "is_current": true
      },
      {
       "stage": "qc",
       "label": "Quality check",
       "owner": "printer",
       "sla_hours": "8",
       "started_at": "2026-12-14T11:00:00Z",
       "due_at": "2026-12-15T09:00:00Z",
       "is_current": false
      },
      {
       "stage": "delivery",
       "label": "Delivery",
       "owner": "printer",
       "sla_hours": "16",
       "started_at": "2026-12-15T09:00:00Z",
       "due_at": "2026-12-16T15:00:00Z",
       "is_current": false
      }
     ]
    },
    "due_date_updated": false,
    "due_date_updated_old": null,
    "due_date_updated_new": null,
    "due_date_acknowledged_at": null
   },
   "quote_request_id": 4,
   "title": "Your Print Manager has done the pricing for you. Review the price and delivery date, then accept when you are ready - your money stays safe in escrow until you confirm delivery.",
   "pricing": {
    "production_cost": "610.00",
    "shop_payout": "610.00",
    "client_total": "976.00",
    "broker_payout": "220.00",
    "printy_fee": "146.00"
   },
   "payment_confirmed": true,
   "payment_status": "confirmed",
   "client_name": "Wanjiku QA",
   "assigned_shop_id": 1,
   "assigned_shop_name": "Kamau Quick Prints",
   "dispatched_at": "2026-12-04T21:08:41.267232Z",
   "from_quote_ref": "QR-20261204-0004",
   "is_late": false,
   "artwork_uploaded": true,
   "artwork_workflow": {
    "source": "buyer_upload",
    "claim_state": "none",
    "review_state": "approved",
    "review_file_id": 3,
    "review_note": "",
    "reviewed_at": "2026-12-04T20:01:01.019429+00:00",
    "reviewed_by": 8,
    "claimed_at": null,
    "claimed_by": null,
    "accepted_at": null,
    "accepted_by": null,
    "declined_at": null,
    "declined_by": null,
    "decline_reason": "",
    "printer_acknowledged_at": null,
    "printer_acknowledged_by": null,
    "satisfied": true,
    "payment_block_reason": null,
    "stage_owner": "buyer"
   },
   "artwork_confirmation": {
    "state": "not_required",
    "requested_at": null,
    "requested_by": null,
    "responded_at": null,
    "responded_by": null,
    "note": ""
   },
   "artwork_missing": false,
   "can_dispatch": false
  },
  "settlement": {
   "production_cost": 610.0,
   "shop_payout": 610.0,
   "broker_payout": 220.0,
   "printy_fee": 146.0,
   "client_total": 976.0,
   "source": "quote_financial_split"
  }
 }
} as const
