import type { Db } from '../types/common'
import type { Machine, TcnCheck, TcnConfig, TcnState } from '../types/machine'
import { find, requireRule, whole } from '../utils/validation'
import type { Context } from './mockDb'

export const defaultTcnPin = '00000000'

export function defaultTcnState(): TcnState {
  return {
    board: 'TCN_RED',
    cashEnabled: false,
    cashBox: 0,
    network: { mode: 'DHCP', ip: '', server: '' },
    clock: { timeZone: 'Asia/Ho_Chi_Minh', offsetMs: 0 },
    softwareVersion: '1.0.0',
    adImage: '',
    supportActive: false,
    running: true,
    events: [],
    pending: 0,
    unlockedSlots: [],
  }
}

const legacyTcnState = defaultTcnState()

export function getTcnState(machine: Machine): TcnState {
  return machine.tcn ?? legacyTcnState
}

export function getTcnStatus(machine: Machine) {
  const state = getTcnState(machine)
  const connected = machine.active && machine.status !== 'OFFLINE'
  return {
    connected,
    receivingCash: connected && machine.status === 'ONLINE' && state.running && state.cashEnabled,
    pending: connected ? 0 : state.pending,
    defaultPassword: !state.password,
  }
}

function editTcnState(machine: Machine) {
  return (machine.tcn ??= defaultTcnState())
}

function recordTcnEvent(machine: Machine, ctx: Context, action: string, detail: string, queueWhenOffline = true) {
  const state = editTcnState(machine)
  state.events.unshift({ id: ctx.id(), at: ctx.now, action, detail })
  if (state.events.length > 100) state.events.pop()
  state.pending = getTcnStatus(machine).connected ? 0 : state.pending + Number(queueWhenOffline)
}

export function recordTcnConnection(machine: Machine, ctx: Context) {
  const connected = getTcnStatus(machine).connected
  if (!connected) editTcnState(machine).supportActive = false
  recordTcnEvent(machine, ctx, 'Kết nối máy chủ', connected ? 'Đã kết nối' : 'Mất kết nối')
}

export function validTcnIp(value: string) {
  const parts = value.trim().split('.')
  return parts.length === 4 && parts.every((part) => /^\d{1,3}$/.test(part) && Number(part) <= 255)
}

export function validTcnTimeZone(value: string) {
  if (!value.trim()) return false
  try {
    new Intl.DateTimeFormat('vi', { timeZone: value.trim() })
    return true
  } catch {
    return false
  }
}

export function validTcnServer(value: string) {
  const input = value.trim()
  if (!/^https?:\/\//i.test(input) || input.length > 2048) return false
  try {
    const url = new URL(input)
    return Boolean(url.hostname) && !url.username && !url.password
  } catch {
    return false
  }
}

export function saveTcnConfig(db: Db, ctx: Context, machineId: string, patch: Partial<TcnConfig>) {
  const machine = find(db.machines, machineId, 'máy')
  const state = editTcnState(machine)
  const changed: string[] = []
  if (patch.board !== undefined) {
    requireRule(['TCN_RED', 'TCN_GREEN'].includes(patch.board), 'TCN_BOARD', 'Chọn loại bo mạch TCN.')
    state.board = patch.board
    changed.push('Bộ điều khiển')
  }
  if (patch.cashEnabled !== undefined) {
    state.cashEnabled = patch.cashEnabled
    changed.push('Nhận tiền mặt')
  }
  if (patch.network) {
    const { mode } = patch.network
    const ip = patch.network.ip?.trim() ?? ''
    const server = patch.network.server?.trim() ?? ''
    requireRule(
      mode === 'DHCP' || (mode === 'STATIC' && validTcnIp(ip)),
      'TCN_IP',
      'Nhập địa chỉ IPv4 hợp lệ cho cấu hình IP tĩnh.',
    )
    requireRule(!server || validTcnServer(server), 'TCN_SERVER', 'Nhập địa chỉ máy chủ HTTP hoặc HTTPS.')
    state.network = { mode, ip: mode === 'STATIC' ? ip : '', server }
    changed.push('Kết nối mạng')
  }
  if (patch.clock) {
    const { offsetMs } = patch.clock
    const timeZone = patch.clock.timeZone.trim()
    requireRule(validTcnTimeZone(timeZone), 'TCN_TIME_ZONE', 'Chọn múi giờ hợp lệ.')
    requireRule(
      Number.isSafeInteger(offsetMs) && Number.isFinite(new Date(Date.parse(ctx.now) + offsetMs).getTime()),
      'TCN_CLOCK',
      'Nhập thời gian máy hợp lệ.',
    )
    state.clock = { timeZone, offsetMs }
    changed.push('Đồng hồ máy')
  }
  if (patch.softwareVersion !== undefined) {
    const version = patch.softwareVersion.trim()
    requireRule(getTcnStatus(machine).connected, 'TCN_OFFLINE', 'Kết nối máy trước khi cập nhật phần mềm.')
    requireRule(version.length > 0 && version.length <= 64, 'TCN_VERSION', 'Nhập phiên bản tối đa 64 ký tự.')
    state.softwareVersion = version
    changed.push('Phần mềm ' + version)
  }
  if (patch.adImage !== undefined) {
    const url = patch.adImage.trim()
    requireRule(
      !url || (validTcnServer(url) && new URL(url).protocol === 'https:'),
      'TCN_AD_IMAGE',
      'Nhập địa chỉ ảnh HTTPS.',
    )
    state.adImage = url
    changed.push('Ảnh quảng cáo')
  }
  if (changed.length) recordTcnEvent(machine, ctx, 'Lưu cấu hình', changed.join(', '))
  return state
}

export function recordTcnCash(db: Db, ctx: Context, machineId: string, amount: number) {
  const machine = find(db.machines, machineId, 'máy')
  const state = editTcnState(machine)
  requireRule(getTcnStatus(machine).receivingCash, 'TCN_CASH_DISABLED', 'Máy chưa sẵn sàng nhận tiền mặt.')
  requireRule(whole(amount, 1) && whole(state.cashBox + amount), 'TCN_CASH', 'Nhập số tiền nguyên dương.')
  state.cashBox += amount
  recordTcnEvent(machine, ctx, 'Thử nhận tiền', amount + ' ₫')
  return state.cashBox
}

export function resetTcnCash(db: Db, ctx: Context, machineId: string) {
  const machine = find(db.machines, machineId, 'máy')
  const state = editTcnState(machine)
  recordTcnEvent(machine, ctx, 'Đặt lại hộp tiền', state.cashBox + ' ₫ → 0 ₫')
  state.cashBox = 0
  return state.cashBox
}

function getTcnMotor(db: Db, machineId: string, slotId: string) {
  const machine = find(db.machines, machineId, 'máy')
  const slot = find(db.slots, slotId, 'ô hàng')
  requireRule(slot.machineId === machine.id && !slot.retired, 'TCN_MOTOR', 'Ô hàng không thuộc máy hiện tại.')
  requireRule(getTcnStatus(machine).connected, 'TCN_OFFLINE', 'Kết nối máy trước khi thao tác động cơ.')
  return { machine, slot }
}

export function unlockTcnMotor(db: Db, ctx: Context, machineId: string, slotId: string) {
  const { machine, slot } = getTcnMotor(db, machineId, slotId)
  const state = editTcnState(machine)
  if (!state.unlockedSlots.includes(slot.id)) state.unlockedSlots.push(slot.id)
  recordTcnEvent(machine, ctx, 'Mở khóa động cơ', 'Ô ' + slot.code)
  return slot
}

export function checkTcnMotor(db: Db, ctx: Context, machineId: string, slotId: string) {
  const { machine, slot } = getTcnMotor(db, machineId, slotId)
  const ok = slot.motorStatus === 'OK'
  recordTcnEvent(machine, ctx, 'Kiểm tra động cơ', 'Ô ' + slot.code + (ok ? ' hoạt động' : ' báo lỗi'))
  return { ok, code: slot.code }
}

export function diagnoseTcn(db: Db, ctx: Context, machineId: string) {
  const machine = find(db.machines, machineId, 'máy')
  const state = editTcnState(machine)
  const status = getTcnStatus(machine)
  const slots = db.slots.filter((slot) => slot.machineId === machineId && !slot.retired)
  const errors = slots.filter((slot) => slot.motorStatus === 'ERROR')
  const checks: TcnCheck[] = [
    {
      label: 'Máy chủ',
      ok: status.connected,
      detail: status.connected ? 'Đang kết nối' : 'Mất kết nối',
    },
    {
      label: 'Ứng dụng bán hàng',
      ok: state.running,
      detail: state.running ? 'Đang chạy' : 'Đã thoát',
    },
    {
      label: 'Đầu đọc thẻ',
      ok: machine.reader === 'OK',
      detail: machine.reader === 'OK' ? 'Sẵn sàng' : 'Đang báo lỗi',
    },
    {
      label: 'Động cơ',
      ok: slots.length > 0 && errors.length === 0,
      detail: errors.length
        ? 'Ô báo lỗi: ' + errors.map((slot) => slot.code).join(', ')
        : slots.length + ' ô có động cơ hoạt động',
    },
  ]
  state.lastDiagnosis = { at: ctx.now, checks }
  recordTcnEvent(
    machine,
    ctx,
    'Tự kiểm tra máy',
    checks.filter((check) => check.ok).length + '/' + checks.length + ' mục đạt',
  )
  return checks
}

export function setTcnSupport(db: Db, ctx: Context, machineId: string, active: boolean) {
  const machine = find(db.machines, machineId, 'máy')
  requireRule(!active || getTcnStatus(machine).connected, 'TCN_OFFLINE', 'Kết nối máy để mở hỗ trợ từ xa.')
  editTcnState(machine).supportActive = active
  recordTcnEvent(machine, ctx, 'Hỗ trợ từ xa', active ? 'Đã mở phiên mô phỏng' : 'Đã đóng phiên mô phỏng')
  return active
}

export function clearTcnData(db: Db, ctx: Context, machineId: string, source: 'ADMIN' | 'REMOTE') {
  const machine = find(db.machines, machineId, 'máy')
  const state = editTcnState(machine)
  requireRule(
    source === 'ADMIN' || (state.supportActive && getTcnStatus(machine).connected),
    'TCN_SUPPORT',
    'Mở phiên hỗ trợ từ xa trước khi xóa dữ liệu.',
  )
  Object.assign(state, { cashBox: 0, events: [], pending: 0, unlockedSlots: [] })
  delete state.lastDiagnosis
  recordTcnEvent(machine, ctx, 'Xóa dữ liệu vận hành', source === 'ADMIN' ? 'Admin' : 'Hỗ trợ từ xa', false)
  return state
}

export function setTcnRunning(db: Db, ctx: Context, machineId: string, running: boolean) {
  const machine = find(db.machines, machineId, 'máy')
  editTcnState(machine).running = running
  recordTcnEvent(machine, ctx, 'Ứng dụng bán hàng', running ? 'Đã khởi động' : 'Đã thoát')
  return running
}

function toHex(bytes: Uint8Array) {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

async function deriveTcnPin(password: string, salt: Uint8Array<ArrayBuffer>) {
  requireRule(globalThis.crypto?.subtle, 'TCN_CRYPTO', 'Mở ứng dụng qua HTTPS hoặc localhost để đổi mật khẩu.')
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, [
    'deriveBits',
  ])
  const digest = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', iterations: 600_000, salt },
    key,
    256,
  )
  return toHex(new Uint8Array(digest))
}

export async function prepareTcnPassword(password: string) {
  requireRule(
    /^\d{8}$/.test(password) && password !== defaultTcnPin,
    'TCN_PIN',
    'Mật khẩu kỹ thuật phải có 8 chữ số và khác mật khẩu mặc định.',
  )
  requireRule(globalThis.crypto?.subtle, 'TCN_CRYPTO', 'Mở ứng dụng qua HTTPS hoặc localhost để đổi mật khẩu.')
  const salt = crypto.getRandomValues(new Uint8Array(16))
  return { salt: toHex(salt), hash: await deriveTcnPin(password, salt) }
}

export async function verifyTcnPassword(password: string, stored: TcnState['password']) {
  if (!stored) return password === defaultTcnPin
  if (!/^\d{8}$/.test(password)) return false
  const salt = Uint8Array.from(stored.salt.match(/../g) ?? [], (pair) => Number.parseInt(pair, 16))
  return (await deriveTcnPin(password, salt)) === stored.hash
}

export function storeTcnPassword(machine: Machine, ctx: Context, password: NonNullable<TcnState['password']>) {
  editTcnState(machine).password = password
  recordTcnEvent(machine, ctx, 'Đổi mật khẩu kỹ thuật', 'Đã lưu mật khẩu mới')
}
