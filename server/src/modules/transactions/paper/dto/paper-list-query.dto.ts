// paper-list-query.dto.ts
import { OptionalQueryText } from '../paper-query.util.js';

export class PaperListQueryDto {
  @OptionalQueryText() page?: string;
  @OptionalQueryText() pageSize?: string;
  @OptionalQueryText() status?: string;
  @OptionalQueryText() dateFrom?: string;
  @OptionalQueryText() dateTo?: string;
  @OptionalQueryText() order?: string;
  @OptionalQueryText() include?: string;
}
