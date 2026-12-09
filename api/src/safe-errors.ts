import {ArgumentsHost,Catch,ExceptionFilter,HttpException} from '@nestjs/common';

// Database driver errors may include bound credential parameters. Never serialize or log them.
@Catch()
export class SafeErrors implements ExceptionFilter {
 catch(error:unknown,host:ArgumentsHost){
  const response=host.switchToHttp().getResponse();
  if(error instanceof HttpException){
   const body=error.getResponse();
   response.status(error.getStatus()).json(typeof body==='string'?{statusCode:error.getStatus(),message:body}:body);
  }else response.status(500).json({statusCode:500,message:'Operasi gagal. Coba lagi.'});
 }
}
