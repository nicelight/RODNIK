import type { operations, components } from '../record-api'
type Report = operations['reportInvitationIssue']['requestBody']['content']['application/json']

// The only client event data is the closed enum pair; no token, URL,
// user/target ID, exception, or body is sent.
export async function reportInvitationIssue(step:Report['step'], reason:Report['reason']):Promise<string> {
  try {
    const response=await fetch('/api/access/invitation-issues',{
      method:'POST',cache:'no-store',keepalive:true,headers:{'X-Rodnik':'1','Content-Type':'application/json'},
      body:JSON.stringify({step,reason}),
    })
    return response.status===201 ? invitationProblemKey(response) : ''
  } catch { return '' }
}
export async function invitationProblemKey(response:Response):Promise<string>{
  try {
    const data:components['schemas']['InvitationProblem']=await response.json()
    return typeof data.feedbackKey==='string' ? data.feedbackKey : ''
  } catch { return '' }
}
