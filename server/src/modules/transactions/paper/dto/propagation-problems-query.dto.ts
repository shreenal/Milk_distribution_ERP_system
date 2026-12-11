// propagation-problems-query.dto.ts
import { OptionalQueryText } from '../paper-query.util.js';

export class PropagationProblemsQueryDto {
  @OptionalQueryText() limit?: string;
  @OptionalQueryText() afterId?: string;
}
