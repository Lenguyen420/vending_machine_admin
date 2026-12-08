import { useState } from 'react'
import { Alert, Button, Form, Input, InputNumber, Progress, Select, Steps } from 'antd'
import { useNavigate } from 'react-router-dom'
import type { Machine, MachineInput, ShelfInput, TcnClock, TcnNetwork } from '../../types/machine'
import { useAppStore } from '../../stores/useAppStore'
import { machineSlots } from '../../stores/selectors'
import { shelfLabel, slotCode } from '../../services/machineService'
import { defaultTcnPin, defaultTcnState } from '../../services/tcnService'
import { key } from '../../utils/validation'
import { useAction } from '../common/ConfirmDialog'
import { MachineForm } from './MachineForm'
import { PaymentFields } from './PaymentConfig'
import { TcnClockFields, TcnNetworkFields } from './TcnSettingsFields'
import { methods } from '../../static/status'
const blankSlot = () => ({ capacity: 10, productId: null })
const blankShelf = () => ({ slots: Array.from({ length: 4 }, blankSlot) })
const emptyMachine: MachineInput = {
  name: '',
  code: '',
  location: '',
  model: '',
  serial: '',
  manager: '',
  methods: ['INTERNAL_CARD', 'BANK_CARD'],
  terminal: '',
  reader: 'OK',
}
const commonSteps = {
  info: { key: 'info', title: 'Thông tin máy' },
  shelves: { key: 'shelves', title: 'Cấu hình kệ' },
  payment: { key: 'payment', title: 'Thanh toán' },
} as const
const installationSteps = [
  { key: 'password', title: 'Thay đổi mật khẩu' },
  commonSteps.info,
  commonSteps.shelves,
  { key: 'network', title: 'Cài kết nối mạng' },
  { key: 'clock', title: 'Cài đặt thời gian' },
  commonSteps.payment,
  { key: 'review', title: 'Tự kiểm tra & lưu' },
] as const
const editSteps = [
  commonSteps.info,
  commonSteps.shelves,
  commonSteps.payment,
  { key: 'review', title: 'Kiểm tra & lưu' },
] as const
export function MachineWizard({ machine }: { machine?: Machine }) {
  const db = useAppStore((s) => s.db)
  const navigate = useNavigate()
  const { report } = useAction()
  const [step, setStep] = useState(0)
  const [tested, setTested] = useState(false)
  const [saving, setSaving] = useState(false)
  const [draft, setDraft] = useState<MachineInput>(machine ?? emptyMachine)
  const [password, setPassword] = useState('')
  const [network, setNetwork] = useState(() => defaultTcnState().network)
  const [clock, setClock] = useState(() => defaultTcnState().clock)
  const [error, setError] = useState('')
  const [shelves, setShelves] = useState<ShelfInput[]>(() => {
    if (!machine) return Array.from({ length: 3 }, blankShelf)
    const slots = machineSlots(db, machine.id)
    return db.shelves
      .filter((s) => s.machineId === machine.id && slots.some((slot) => slot.shelfId === s.id))
      .sort((a, b) => a.position - b.position)
      .map((s) => ({
        slots: slots
          .filter((slot) => slot.shelfId === s.id)
          .sort((a, b) => a.code.localeCompare(b.code))
          .map(({ capacity, productId }) => ({ capacity, productId })),
      }))
  })
  const steps = machine ? editSteps : installationSteps
  const current = steps[step]
  const go = (next: number) => {
    setError('')
    setTested(false)
    setStep(next)
  }
  const resize = (count: number) =>
    setShelves((previous) => Array.from({ length: count }, (_, i) => previous[i] ?? blankShelf()))
  const changeSlots = (row: number, slots: ShelfInput['slots']) =>
    setShelves((previous) => previous.map((s, index) => (index === row ? { slots } : s)))
  const advance = (values: Partial<MachineInput>) => {
    const next = { ...draft, ...values }
    if (
      current.key === 'info' &&
      db.machines.some(
        (m) => m.id !== machine?.id && (key(m.code) === key(next.code) || key(m.serial) === key(next.serial)),
      )
    ) {
      setError('Mã máy hoặc số serial đã tồn tại.')
      return
    }
    setDraft(next)
    go(step + 1)
  }
  const save = async () => {
    setError('')
    setSaving(true)
    try {
      const actions = useAppStore.getState()
      const result = machine
        ? actions.updateMachine(machine.id, draft, shelves)
        : await actions.installTcnMachine(draft, shelves, { password, network, clock })
      const saved = report(result, machine ? 'Đã cập nhật máy' : 'Đã lắp đặt máy')
      if (saved) navigate('/machines/' + saved.id)
      else if (!result.ok) setError(result.message)
    } finally {
      setSaving(false)
    }
  }
  const navigation = (
    <div className="form-submit">
      {step > 0 && <Button onClick={() => go(step - 1)}>Quay lại</Button>}
      <Button type="primary" htmlType="submit">
        Tiếp tục
      </Button>
    </div>
  )
  return (
    <section className="panel panel-pad page-stack">
      {machine ? (
        <Steps current={step} size="small" items={[...steps]} />
      ) : (
        <div>
          <p className="muted">
            Bước {step + 1}/{steps.length}
          </p>
          <h2>{current.title}</h2>
          <Progress
            aria-label="Tiến độ lắp đặt"
            steps={steps.length}
            percent={(step / steps.length) * 100}
            showInfo={false}
          />
        </div>
      )}
      {error && <Alert type="error" showIcon title={error} />}
      {current.key === 'password' && (
        <Form<{ password: string; confirmPassword: string }>
          key={current.key}
          layout="vertical"
          initialValues={{ password, confirmPassword: password }}
          onFinish={(values) => {
            setPassword(values.password)
            go(step + 1)
          }}
        >
          <div className="form-grid">
            <Form.Item
              name="password"
              label="Mật khẩu menu kỹ thuật"
              rules={[
                { required: true, pattern: /^\d{8}$/, message: 'Nhập mật khẩu gồm 8 chữ số.' },
                {
                  validator: (_, value: string | undefined) =>
                    value === defaultTcnPin
                      ? Promise.reject(new Error('Chọn mật khẩu khác mật khẩu mặc định.'))
                      : Promise.resolve(),
                },
              ]}
            >
              <Input.Password autoComplete="new-password" inputMode="numeric" maxLength={8} />
            </Form.Item>
            <Form.Item
              name="confirmPassword"
              label="Nhập lại mật khẩu"
              dependencies={['password']}
              rules={[
                ({ getFieldValue }) => ({
                  validator: (_, value) =>
                    value && value === getFieldValue('password')
                      ? Promise.resolve()
                      : Promise.reject(new Error('Mật khẩu nhập lại phải trùng khớp.')),
                }),
              ]}
            >
              <Input.Password autoComplete="new-password" inputMode="numeric" maxLength={8} />
            </Form.Item>
          </div>
          {navigation}
        </Form>
      )}
      {(current.key === 'info' || current.key === 'payment') && (
        <Form key={current.key} layout="vertical" initialValues={draft} onFinish={advance}>
          {current.key === 'info' ? <MachineForm /> : <PaymentFields />}
          {navigation}
        </Form>
      )}
      {current.key === 'network' && (
        <Form<TcnNetwork>
          key={current.key}
          layout="vertical"
          initialValues={network}
          onFinish={(values) => {
            setNetwork({
              ...values,
              ip: values.mode === 'STATIC' ? values.ip.trim() : '',
              server: values.server?.trim() ?? '',
            })
            go(step + 1)
          }}
        >
          <TcnNetworkFields />
          {navigation}
        </Form>
      )}
      {current.key === 'clock' && (
        <Form<TcnClock>
          key={current.key}
          layout="vertical"
          initialValues={clock}
          onFinish={(values) => {
            setClock(values)
            go(step + 1)
          }}
        >
          <TcnClockFields />
          {navigation}
        </Form>
      )}
      {current.key === 'shelves' && (
        <div>
          <label>
            Số tầng{' '}
            <InputNumber
              aria-label="Số tầng"
              min={1}
              max={10}
              precision={0}
              value={shelves.length}
              onChange={(n) => {
                if (n) resize(n)
              }}
            />
          </label>
          {shelves.map(({ slots }, i) => (
            <section key={i} className="shelf-edit">
              <div className="panel-title">
                <h2>Tầng {shelfLabel(i)}</h2>
                <label>
                  Số ô{' '}
                  <InputNumber
                    aria-label={'Số ô tầng ' + shelfLabel(i)}
                    min={1}
                    max={12}
                    precision={0}
                    value={slots.length}
                    onChange={(n) => {
                      if (n)
                        changeSlots(
                          i,
                          Array.from({ length: n }, (_, j) => slots[j] ?? blankSlot()),
                        )
                    }}
                  />
                </label>
              </div>
              <div className="shelf-edit-slots">
                {slots.map((slot, j) => {
                  const code = slotCode(shelfLabel(i), j)
                  const existing =
                    machine &&
                    db.slots.find((s) => s.machineId === machine.id && !s.retired && s.code === code)
                  const change = (values: Partial<typeof slot>) =>
                    changeSlots(
                      i,
                      slots.map((s, k) => (k === j ? { ...s, ...values } : s)),
                    )
                  return (
                    <div className="wizard-slot" key={code}>
                      <strong>
                        {code}
                        {existing ? ' · Tồn ' + existing.quantity : ''}
                      </strong>
                      <Select
                        aria-label={'Sản phẩm ô ' + code}
                        placeholder="Chưa gán"
                        value={slot.productId ?? undefined}
                        allowClear
                        showSearch={{ optionFilterProp: 'label' }}
                        disabled={!!existing && existing.quantity > 0}
                        onChange={(v) => change({ productId: v ?? null })}
                        options={db.products
                          .filter((p) => p.active || p.id === slot.productId)
                          .map((p) => ({ value: p.id, label: p.name }))}
                      />
                      <label>
                        Sức chứa{' '}
                        <InputNumber
                          aria-label={'Sức chứa ô ' + code}
                          value={slot.capacity}
                          min={Math.max(1, existing ? existing.quantity : 0)}
                          precision={0}
                          onChange={(v) => {
                            if (v) change({ capacity: v })
                          }}
                        />
                      </label>
                    </div>
                  )
                })}
              </div>
            </section>
          ))}
          <div className="form-submit">
            <Button onClick={() => go(step - 1)}>Quay lại</Button>
            <Button type="primary" onClick={() => go(step + 1)}>
              Tiếp tục
            </Button>
          </div>
        </div>
      )}
      {current.key === 'review' && (
        <div>
          <dl className="detail-list">
            {Object.entries({
              Máy: draft.name,
              'Mã máy': draft.code,
              'Địa điểm': draft.location,
              Model: draft.model,
              Serial: draft.serial,
              'Người phụ trách': draft.manager,
              'Số tầng': shelves.length,
              'Số ô': shelves.reduce((n, s) => n + s.slots.length, 0),
              'Thanh toán': draft.methods.map((m) => methods[m]).join(', ') || 'Chưa bật',
              ...(!machine && {
                'Kết nối mạng': network.mode === 'STATIC' ? network.ip : 'Tự động (DHCP)',
                'Máy chủ': network.server || 'Chưa cấu hình',
                'Múi giờ': clock.timeZone,
                'Điều chỉnh đồng hồ': (clock.offsetMs / 60_000).toLocaleString('vi-VN') + ' phút',
              }),
            }).map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          {tested && machine && (
            <div className="flow-note">
              <Alert
                showIcon
                type={machine && machine.status !== 'ONLINE' ? 'warning' : 'success'}
                title={
                  machine && machine.status !== 'ONLINE'
                    ? 'Kiểm tra mô phỏng hoàn tất. Máy đang ' +
                      (machine.status === 'OFFLINE' ? 'ngoại tuyến.' : 'bảo trì.')
                    : 'Kiểm tra kết nối mô phỏng thành công.'
                }
              />
            </div>
          )}
          {tested && !machine && (
            <div className="flow-note">
              <Alert
                showIcon
                type={draft.reader === 'ERROR' || !network.server ? 'warning' : 'success'}
                title="Đã tự kiểm tra cấu hình mô phỏng"
                description={
                  <ul>
                    <li>{network.server ? 'Địa chỉ máy chủ hợp lệ.' : 'Chưa cấu hình địa chỉ máy chủ.'}</li>
                    <li>
                      {draft.reader === 'OK' ? 'Đầu đọc thẻ sẵn sàng.' : 'Đầu đọc thẻ đang báo lỗi mô phỏng.'}
                    </li>
                    <li>{shelves.length} tầng đã được cấu hình.</li>
                  </ul>
                }
              />
            </div>
          )}
          <div className="form-submit">
            <Button onClick={() => go(step - 1)} disabled={saving}>
              Quay lại
            </Button>
            <Button onClick={() => setTested(true)} disabled={saving}>
              {machine ? 'Kiểm tra kết nối' : 'Tự kiểm tra'}
            </Button>
            <Button type="primary" onClick={save} disabled={!tested} loading={saving}>
              {machine ? 'Lưu cấu hình' : 'Hoàn tất lắp đặt'}
            </Button>
          </div>
        </div>
      )}
    </section>
  )
}
