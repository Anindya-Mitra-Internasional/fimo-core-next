import { Controller, Get, Req } from '@nestjs/common';
import { authorize, type RequestContext } from './access';

@Controller('session')
export class SessionController {
  @Get()
  async context(@Req() request:RequestContext) {
    return authorize(request,null);
  }
}
