// paper-audit-query.dto.ts
import { OptionalQueryText } from '../paper-query.util.js';

export class PaperAuditQueryDto {
  @OptionalQueryText() action?: string;
  @OptionalQueryText() userId?: string;
  @OptionalQueryText() limit?: string;
  @OptionalQueryText() beforeId?: string;
  @OptionalQueryText() dateFrom?: string;
  @OptionalQueryText() dateTo?: string;
}

// PA-20.8: only the cross-paper log takes a paper filter.
export class GlobalAuditQueryDto extends PaperAuditQueryDto {
  @OptionalQueryText() paperId?: string;
}
