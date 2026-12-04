import { safeTrim } from '~/shared/text'

/**
 * Response (Quote offer) statuses that mean the manager's priced quote has
 * actually gone to the client. `pending`/`draft` responses are still being
 * prepared. Mirrors printy_api quotes/status_normalization.py
 * normalize_quote_response_status (raw and normalized values both listed).
 */
const SENT_RESPONSE_STATUSES = new Set(['sent', 'modified', 'revised', 'accepted', 'rejected', 'declined', 'expired'])

interface QuoteRowLike {
  latest_response?: Record<string, unknown> | null
  managed_job?: Record<string, unknown> | null
}

/**
 * Has the manager sent this quote to the client?
 *
 * This is decided by the RESPONSE, never by the request status. The API
 * normalizes a request the buyer has just submitted (raw_status "submitted")
 * to status "sent" (printy_api quotes/status_normalization.py:28), meaning
 * "sent to the manager". Reading that as "quote sent" hid the prep controls on
 * every new request (QA BUG-002).
 */
export function hasQuoteBeenSent(row: QuoteRowLike | null | undefined): boolean {
  if (!row) return false
  if (row.managed_job) return true
  const response = row.latest_response
  if (!response || typeof response !== 'object') return false
  const status = safeTrim(response.raw_status ?? response.status).toLowerCase()
  if (status) return SENT_RESPONSE_STATUSES.has(status)
  // A response object without a status: treat it as sent only when it says when.
  return Boolean(response.sent_at)
}
