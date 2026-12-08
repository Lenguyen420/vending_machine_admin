export type MachineStatus = 'ONLINE' | 'OFFLINE' | 'MAINTENANCE'
export type PaymentMethod = 'INTERNAL_CARD' | 'BANK_CARD' | 'QR'
export interface TcnNetwork {
  mode: 'DHCP' | 'STATIC'
  ip: string
  server: string
}
export interface TcnClock {
  timeZone: string
  offsetMs: number
}
export interface TcnConfig {
  cashEnabled: boolean
  board: 'TCN_RED' | 'TCN_GREEN'
  network: TcnNetwork
  clock: TcnClock
  softwareVersion: string
  adImage: string
}
export interface TcnCheck {
  label: string
  ok: boolean
  detail: string
}
export interface TcnEvent {
  id: string
  at: string
  action: string
  detail: string
}
export interface TcnState extends TcnConfig {
  cashBox: number
  password?: { salt: string; hash: string }
  supportActive: boolean
  running: boolean
  events: TcnEvent[]
  pending: number
  unlockedSlots: string[]
  lastDiagnosis?: { at: string; checks: TcnCheck[] }
}
export interface TcnInstallation {
  password: string
  network: TcnNetwork
  clock: TcnClock
}
export interface Machine {
  id: string
  code: string
  name: string
  location: string
  model: string
  serial: string
  status: MachineStatus
  methods: PaymentMethod[]
  lastSeenAt: string
  manager: string
  active: boolean
  terminal: string
  reader: 'OK' | 'ERROR'
  tcn?: TcnState
}
export interface Shelf {
  id: string
  machineId: string
  label: string
  position: number
}
export interface Slot {
  id: string
  machineId: string
  shelfId: string
  code: string
  productId: string | null
  capacity: number
  quantity: number
  lowThreshold: number
  priceOverride: number | null
  active: boolean
  motorStatus: 'OK' | 'ERROR'
  retired?: boolean
}
export type MachineInput = Pick<
  Machine,
  'code' | 'name' | 'location' | 'model' | 'serial' | 'manager' | 'methods' | 'terminal' | 'reader'
>
export interface ShelfInput {
  slots: { capacity: number; productId: string | null }[]
}
export type SlotInput = Pick<
  Slot,
  'capacity' | 'productId' | 'lowThreshold' | 'priceOverride' | 'active' | 'motorStatus'
>
