import { Controller } from '@nestjs/common';
import { RegrasService } from './regras.service';

@Controller('regras')
export class RegrasController {
  constructor(private readonly regrasService: RegrasService) {}
}
