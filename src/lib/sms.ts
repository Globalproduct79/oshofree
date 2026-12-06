// One door for every SMS the platform sends. The provider is picked by SMS_PROVIDER: unset or 'log'
// prints the message to the server log (dev — the OTP code shows in `npm run dev` output); a real
// gateway (Twilio, Africa's Talking) is added here as one more case, nowhere else.

export type SmsProvider = { send(phone: string, message: string): Promise<void> }

const logProvider: SmsProvider = {
  async send(phone, message) {
    console.info(`[sms:log] to ${phone}: ${message}`)
  },
}

export function smsProvider(): SmsProvider {
  switch (process.env.SMS_PROVIDER) {
    // case 'twilio': return twilioProvider — a real gateway lands here, keyed by its own env vars.
    default:
      return logProvider
  }
}
