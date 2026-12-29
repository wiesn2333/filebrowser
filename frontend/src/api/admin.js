import { request } from './client.js'
import { appState } from '../store/app.js'

function passwordHeaders(actorPassword) {
  if (!actorPassword) return {}
  return { 'X-Password': encodeURIComponent(actorPassword) }
}

// ---- Users ---------------------------------------------------------------

export function getSelf() {
  return request('users', { params: { username: 'self' } })
}

export function updateSelf(which, data, actorPassword = '') {
  const username = appState.user?.username || ''
  return request('users', {
    method: 'PATCH',
    params: { username },
    body: { which, data },
    headers: passwordHeaders(actorPassword),
  })
}

export function listUsers() {
  return request('users')
}

export function getUser(username) {
  return request('users', { params: { username } })
}

export function createUser(user, actorPassword = '') {
  return request('users', {
    method: 'POST',
    body: { which: [], data: user },
    headers: passwordHeaders(actorPassword),
  })
}

export function updateUser(username, which, data, actorPassword = '') {
  return request('users', {
    method: 'PATCH',
    params: { username },
    body: { which, data },
    headers: passwordHeaders(actorPassword),
  })
}

export function deleteUser(username, actorPassword = '') {
  return request('users', {
    method: 'DELETE',
    params: { username },
    headers: passwordHeaders(actorPassword),
  })
}

// ---- Access rules & groups ----------------------------------------------

export function getAccessRules(source) {
  return request('access', { params: { source } })
}

export function getAccessRule(source, path) {
  return request('access', { params: { source, path } })
}

export function addAccessRule(source, path, body) {
  return request('access', {
    method: 'POST',
    params: { source, path },
    body,
  })
}

export function deleteAccessRule(source, { path, allow, ruleCategory, value, cascade = false }) {
  const params = {
    source,
    path,
    ruleType: allow ? 'allow' : 'deny',
    ruleCategory,
    value,
  }
  if (cascade) params.cascade = 'true'
  return request('access', { method: 'DELETE', params })
}

export function updateAccessRulePath(source, oldPath, newPath) {
  return request('access', {
    method: 'PATCH',
    body: { source, oldPath, newPath },
  })
}

export function getGroups() {
  return request('access/groups')
}

export function getGroupsWithMembers() {
  return request('access/groups', { params: { members: 'true' } })
}

export function getUserGroups(username) {
  return request('access/groups', { params: { user: username } })
}

export function saveGroup(group, members, create = false) {
  return request('access/group', {
    method: 'PUT',
    body: { group, members, create },
  })
}

export function deleteGroup(group) {
  return request('access/group', {
    method: 'DELETE',
    params: { group },
  })
}

export function saveUserGroups(username, groups) {
  return request('access/user-groups', {
    method: 'PUT',
    body: { user: username, groups },
  })
}

// ---- User defaults / enforcement metadata --------------------------------

export function getUserDefaults() {
  return request('settings/user-defaults')
}

export function patchUserDefaults(patch) {
  return request('settings/user-defaults', {
    method: 'PATCH',
    body: patch,
  })
}

export function getToolAccessDefaults() {
  return request('settings/tool-access-defaults')
}

export function patchToolAccessDefaults(payload) {
  return request('settings/tool-access-defaults', {
    method: 'PATCH',
    body: payload,
  })
}

export function getSidebarLinkDefaults() {
  return request('settings/sidebar-link-defaults')
}

export function patchSidebarLinkDefaults(payload) {
  return request('settings/sidebar-link-defaults', {
    method: 'PATCH',
    body: payload,
  })
}

export function getShareDefaults() {
  return request('settings/share-defaults')
}

export function patchShareDefaults(patch) {
  return request('settings/share-defaults', {
    method: 'PATCH',
    body: patch,
  })
}

// ---- Source access defaults ---------------------------------------------

export function getSourceSettings() {
  return request('settings/source')
}

export function patchSourceSettings(patch) {
  return request('settings/source', {
    method: 'PATCH',
    body: patch,
  })
}

// ---- Shares --------------------------------------------------------------

export function listShares() {
  return request('share/list')
}

export function createShare(body) {
  return request('share', { method: 'POST', body })
}

export function updateShare(body) {
  return request('share', { method: 'POST', body })
}

export function updateSharePath(hash, path) {
  return request('share', {
    method: 'PATCH',
    body: { hash, path },
  })
}

export function deleteShare(hash) {
  return request('share', {
    method: 'DELETE',
    params: { hash },
  })
}

// ---- API tokens ----------------------------------------------------------

export async function listTokens() {
  try {
    const data = await request('auth/token/list')
    return Array.isArray(data) ? data : []
  } catch (err) {
    if (err?.status === 404) return []
    throw err
  }
}

export function createToken({ name, days, minimal, permissions }) {
  return request('auth/token', {
    method: 'POST',
    params: {
      name,
      days,
      minimal: minimal ? 'true' : 'false',
      permissions,
    },
  })
}

export function deleteToken(name) {
  return request('auth/token', {
    method: 'DELETE',
    params: { name },
  })
}

// ---- Media settings ------------------------------------------------------

export function getMediaSettings() {
  return request('settings/media')
}

export function patchMediaSettings(patch) {
  return request('settings/media', {
    method: 'PATCH',
    body: patch,
  })
}

// ---- System settings -----------------------------------------------------

export function getAnalytics() {
  return request('settings/analytics')
}

export function updateAnalytics(enabled) {
  return request('settings/analytics', {
    method: 'PUT',
    body: { enabled },
  })
}

export function getConfigYaml({ full = true, comments = true } = {}) {
  return request('settings/config', {
    params: {
      full: full ? 'true' : 'false',
      comments: comments ? 'true' : 'false',
    },
  })
}

// ---- Folder quotas (optional admin API) ----------------------------------

export function listFolderQuotas(source, params = {}) {
  return request('quotas', { params: { source, ...params } })
}

export function createFolderQuota(body) {
  return request('quotas', { method: 'POST', body })
}

export function updateFolderQuota(source, params, body) {
  return request('quotas', {
    method: 'PATCH',
    params: { source, ...params },
    body,
  })
}

export function deleteFolderQuota(source, path, username = '') {
  return request('quotas', {
    method: 'DELETE',
    params: { source, path, username },
  })
}
