import { vi } from 'vitest'
import { db } from '@/lib/db'

type Handler = (req: Request, ctx: { params: Promise<{ code: string }> }) => Promise<Response>
const params = (code: string) => ({ params: Promise.resolve({ code }) })

// Clears the one-a-minute throttle so a suite can reuse a number freely.
export function ageChallenges() {
  return db.otpChallenge.updateMany({ data: { createdAt: new Date(Date.now() - 61_000) } })
}

// The landing page's Share and earn, walked whole: leave the details, read the code off the log
// provider's line, send it back. Hands back the /verify response — or the /details one when that
// step already refused (a foreign number, an ended offer), which is when there is no code to send.
export async function detailsThroughOtp(
  postDetails: Handler,
  postVerify: Handler,
  code: string,
  fields: Record<string, string>,
  headers: Record<string, string> = {},
): Promise<Response> {
  await ageChallenges()
  const info = vi.spyOn(console, 'info').mockImplementation(() => {})
  try {
    const left = await postDetails(
      new Request(`http://localhost/o/${code}/details`, { method: 'POST', body: new URLSearchParams(fields), headers }),
      params(code),
    )
    const challenge = /name="challenge" value="([^"]+)"/.exec(await left.clone().text())?.[1]
    const otp = info.mock.calls.map((c) => String(c[0])).join('\n').match(/\b(\d{6})\b/)?.[1]
    if (!challenge || !otp) return left
    return postVerify(
      new Request(`http://localhost/o/${code}/verify`, {
        method: 'POST',
        body: new URLSearchParams({ challenge, code: otp }),
        headers,
      }),
      params(code),
    )
  } finally {
    info.mockRestore()
  }
}
