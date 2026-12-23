export function verifyRazorpayPaymentSignature(
  orderId: string,
  paymentId: string,
  signature: string,
  keySecret: string,
): boolean;
export function verifyWebhookSignature(rawBody: string, signature: string, secret: string): boolean;
export function handleCheckout(req: any, res: any): Promise<void>;
export function handleVerify(req: any, res: any): Promise<void>;
export function handleWebhook(req: any, res: any): Promise<void>;
export default function handler(req: any, res: any): Promise<void>;
