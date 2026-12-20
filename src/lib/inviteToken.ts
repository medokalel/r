const KEY = 'icasco.inviteToken'

/** The CAB invite token from a `/register?invite=…` link; kept for the tab so the final register call can send it. */
export const rememberInviteToken = (token: string) => sessionStorage.setItem(KEY, token)
export const getInviteToken = () => sessionStorage.getItem(KEY)
export const clearInviteToken = () => sessionStorage.removeItem(KEY)
