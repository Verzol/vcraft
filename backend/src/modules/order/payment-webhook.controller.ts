import { Body, Controller, Headers, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { Public } from '../../common/decorators/auth.decorators';
import { OrderPaymentService } from './order-payment.service';

/** `POST /payments/webhooks/{provider}`: signed result from the payment gateway (UC-31 Alt-02). */
@ApiExcludeController()
@Controller('payments/webhooks')
export class PaymentWebhookController {
  constructor(private readonly payments: OrderPaymentService) {}

  @Public()
  @Post(':provider')
  @HttpCode(HttpStatus.OK)
  receive(
    @Param('provider') provider: string,
    @Body() body: unknown,
    @Headers() headers: Record<string, string | string[] | undefined>,
  ) {
    return this.payments.handleWebhook(provider, body, headers);
  }
}
