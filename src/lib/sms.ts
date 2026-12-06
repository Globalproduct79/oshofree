// One door for every SMS the platform sends. The provider is picked by SMS_PROVIDER: 'log' (or unset,
// outside production) prints to the server log (dev — the OTP code shows in `npm run dev` output); a
// real gateway (Twilio, Africa's Talking) is added here as one more case, nowhere else. In production
// an unset provider REFUSES to send rather than leak codes into logs (fail closed).

export type SmsProvider = { send(phone: string, message: string): Promise<void> }

// The last 4 digits only: a server log never carries a full MSISDN.
const redact = (phone: string) => `···${phone.slice(-4)}`

const logProvider: SmsProvider = {
  async send(phone, message) {
    console.info(`[sms:log] to ${redact(phone)}: ${message}`)
  },
}

const noProvider: SmsProvider = {
  async send() {
    throw new Error('SMS_PROVIDER is not configured: refusing to send (codes must not go to logs in production)')
  },
}

export function smsProvider(): SmsProvider {
  switch (process.env.SMS_PROVIDER) {
    // case 'twilio': return twilioProvider — a real gateway lands here, keyed by its own env vars.
    case 'log':
      return logProvider
    default:
      return process.env.NODE_ENV === 'production' ? noProvider : logProvider
  }
}
