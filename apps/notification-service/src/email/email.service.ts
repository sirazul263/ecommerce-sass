import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import { EmailTemplate } from '@ecommerce/shared-types';

interface SendEmailOptions {
  to: string;
  subject: string;
  template: EmailTemplate;
  data: Record<string, unknown>;
}

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private transporter: nodemailer.Transporter;

  constructor(private readonly config: ConfigService) {
    this.transporter = nodemailer.createTransport({
      host: this.config.get<string>('SMTP_HOST', 'smtp.sendgrid.net'),
      port: this.config.get<number>('SMTP_PORT', 587),
      secure: false,
      auth: {
        user: this.config.get<string>('SMTP_USER', 'apikey'),
        pass: this.config.getOrThrow<string>('SMTP_PASS'),
      },
    });
  }

  async send(options: SendEmailOptions): Promise<void> {
    const html = this.renderTemplate(options.template, options.data);

    try {
      await this.transporter.sendMail({
        from: `"eCommerce" <${this.config.get('EMAIL_FROM', 'noreply@example.com')}>`,
        to: options.to,
        subject: options.subject,
        html,
      });
      this.logger.log(`Email sent to ${options.to} — ${options.subject}`);
    } catch (error) {
      this.logger.error(`Failed to send email to ${options.to}`, error);
      throw error;
    }
  }

  private renderTemplate(
    template: EmailTemplate,
    data: Record<string, unknown>,
  ): string {
    const templates: Record<EmailTemplate, (d: Record<string, unknown>) => string> = {
      [EmailTemplate.ORDER_PLACED]: (d) => `
        <h1>Order Placed!</h1>
        <p>Your order <strong>#${d['orderId']}</strong> has been placed successfully.</p>
        <p>Total: <strong>$${d['total']}</strong></p>
        <p>We will notify you once your order is confirmed.</p>
      `,
      [EmailTemplate.ORDER_CONFIRMED]: (d) => `
        <h1>Order Confirmed!</h1>
        <p>Great news! Your order <strong>#${d['orderId']}</strong> has been confirmed.</p>
        <p>We are processing your payment now.</p>
      `,
      [EmailTemplate.ORDER_SHIPPED]: (d) => `
        <h1>Your Order is on the Way!</h1>
        <p>Order <strong>#${d['orderId']}</strong> has been shipped.</p>
        <p>Tracking: <strong>${d['trackingNumber'] ?? 'N/A'}</strong></p>
      `,
      [EmailTemplate.ORDER_DELIVERED]: (d) => `
        <h1>Order Delivered!</h1>
        <p>Your order <strong>#${d['orderId']}</strong> has been delivered.</p>
        <p>Thank you for shopping with us!</p>
      `,
      [EmailTemplate.PAYMENT_SUCCESS]: (d) => `
        <h1>Payment Successful!</h1>
        <p>Payment of <strong>$${d['amount']} ${d['currency']}</strong> received for order
        <strong>#${d['orderId']}</strong>.</p>
      `,
      [EmailTemplate.PAYMENT_FAILED]: (d) => `
        <h1>Payment Failed</h1>
        <p>We were unable to process payment for order <strong>#${d['orderId']}</strong>.</p>
        <p>Reason: ${d['reason']}</p>
        <p>Please try again or contact support.</p>
      `,
      [EmailTemplate.WELCOME]: (d) => `
        <h1>Welcome to eCommerce!</h1>
        <p>Hi <strong>${d['firstName']}</strong>, welcome aboard!</p>
      `,
      [EmailTemplate.PASSWORD_RESET]: (d) => `
        <h1>Password Reset</h1>
        <p>Click <a href="${d['resetUrl']}">here</a> to reset your password.</p>
        <p>This link expires in 1 hour.</p>
      `,
    };

    return templates[template]?.(data) ?? `<p>${JSON.stringify(data)}</p>`;
  }
}
