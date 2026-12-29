import {
  generateOTP,
  verifyOTP,
  beginPasskeyRegistration,
  deletePasskeyCredential,
} from './client.js'

export {
  generateOTP,
  verifyOTP,
  beginPasskeyRegistration,
  deletePasskeyCredential,
}

export function isPasskeyPasswordRequired(err) {
  return (
    err?.status === 401 &&
    /X-Password|password/i.test(String(err?.message || ''))
  )
}

export function isPasskeyPasswordCancelled(err) {
  return err?.cancelled === true || err?.name === 'PasskeyActorPasswordCancelled'
}
