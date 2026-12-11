// paper-stuck-query.dto.ts
import { OptionalQueryText } from '../paper-query.util.js';

export class PaperStuckQueryDto {
  @OptionalQueryText() days?: string;
}
