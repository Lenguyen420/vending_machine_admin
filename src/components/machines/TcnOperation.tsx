import { Alert, Button, Empty, Form, Input, Select, Switch, Tag } from 'antd'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { defaultTcnPin, getTcnState, getTcnStatus } from '../../services/tcnService'
import { useAppStore } from '../../stores/useAppStore'
import { machineSlots, revenue } from '../../stores/selectors'
import type { Machine, TcnClock } from '../../types/machine'
import { money } from '../../utils/currency'
import { dateTime } from '../../utils/date'
import { LinkButton } from '../common/LinkButton'
import { useAction } from '../common/ConfirmDialog'
import { NumberField, TextField } from '../common/FormFields'
import type { TcnOperationKey } from './TcnPanel'
import { TcnClockFields, TcnNetworkFields } from './TcnSettingsFields'

import { tcnBoardLabels } from '../../static/status'

function SaveButton({ children = 'Lưu cấu hình' }: { children?: string }) {
  return (
    <Button type="primary" htmlType="submit">
      {children}
    </Button>
  )
}

function MachineClock({ clock }: { clock: TcnClock }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 10_000)
    return () => window.clearInterval(timer)
  }, [])
  const display = new Intl.DateTimeFormat('vi-VN', {
    timeZone: clock.timeZone,
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(now + clock.offsetMs)

  return <p className="flow-note">Giờ trên máy {display}</p>
}

function PasswordForm({ machine }: { machine: Machine }) {
  const [form] = Form.useForm()
  const [saving, setSaving] = useState(false)
  const { report } = useAction()
  const defaults = !getTcnState(machine).password
  const pinRules = [
    { required: true, message: 'Nhập mật khẩu.' },
    { pattern: /^\d{8}$/, message: 'Mật khẩu phải gồm 8 chữ số.' },
  ]
  return (
    <Form
      form={form}
      layout="vertical"
      onFinish={async ({ current, next }) => {
        setSaving(true)
        try {
          const result = await useAppStore.getState().changeTcnPassword(machine.id, current, next)
          report(result, 'Đã đổi mật khẩu kỹ thuật')
          if (result.ok) form.resetFields()
        } finally {
          setSaving(false)
        }
      }}
    >
      {defaults && (
        <Alert
          showIcon
          type="warning"
          className="flow-note"
          title={'Mật khẩu mặc định của máy mô phỏng là ' + defaultTcnPin}
        />
      )}
      <Form.Item name="current" label="Mật khẩu hiện tại" rules={pinRules}>
        <Input.Password inputMode="numeric" maxLength={8} autoComplete="current-password" />
      </Form.Item>
      <Form.Item name="next" label="Mật khẩu mới" rules={pinRules}>
        <Input.Password inputMode="numeric" maxLength={8} autoComplete="new-password" />
      </Form.Item>
      <Form.Item
        name="confirm"
        label="Xác nhận mật khẩu mới"
        dependencies={['next']}
        rules={[
          ...pinRules,
          ({ getFieldValue }) => ({
            validator: (_, value) =>
              value === getFieldValue('next')
                ? Promise.resolve()
                : Promise.reject(new Error('Mật khẩu xác nhận chưa khớp.')),
          }),
        ]}
      >
        <Input.Password inputMode="numeric" maxLength={8} autoComplete="new-password" />
      </Form.Item>
      <Button htmlType="submit" type="primary" loading={saving}>
        Đổi mật khẩu
      </Button>
    </Form>
  )
}

function downloadConfig(machine: Machine) {
  const state = getTcnState(machine)
  const config = {
    machineCode: machine.code,
    model: machine.model,
    board: state.board,
    cashEnabled: state.cashEnabled,
    paymentMethods: machine.methods,
    terminal: machine.terminal,
    network: state.network,
    clock: state.clock,
    softwareVersion: state.softwareVersion,
    adImage: state.adImage,
  }
  const blob = new Blob([JSON.stringify(config, null, 2) + '\n'], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = machine.code + '-tcn.json'
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function TcnOperation({ operation, machine }: { operation: TcnOperationKey; machine: Machine }) {
  const db = useAppStore((store) => store.db)
  const [motorFeedback, setMotorFeedback] = useState<{ ok: boolean; message: string }>()
  const { confirm, report } = useAction()
  const state = getTcnState(machine)
  const tcnStatus = getTcnStatus(machine)
  const actions = useAppStore.getState()
  const machineId = machine.id
  const save = (patch: Parameters<typeof actions.saveTcnConfig>[1], success?: string) =>
    report(actions.saveTcnConfig(machineId, patch), success)

  switch (operation) {
    case 'revenue': {
      const orders = db.orders.filter((order) => order.machineId === machineId)
      return (
        <div className="form-flow">
          <dl className="detail-list">
            <div>
              <dt>Doanh thu thuần</dt>
              <dd>{money(revenue(orders))}</dd>
            </div>
            <div>
              <dt>Đơn thành công</dt>
              <dd>{orders.filter((order) => order.status === 'SUCCESS').length}</dd>
            </div>
            <div>
              <dt>Đơn đã hoàn tiền</dt>
              <dd>{orders.filter((order) => order.status === 'REFUNDED').length}</dd>
            </div>
          </dl>
          <LinkButton to={'/transactions?machine=' + encodeURIComponent(machineId)}>
            Xem giao dịch của máy
          </LinkButton>
        </div>
      )
    }
    case 'cash':
      return (
        <div className="form-flow">
          <dl className="detail-list">
            <div>
              <dt>Số tiền trong hộp</dt>
              <dd>{money(state.cashBox)}</dd>
            </div>
          </dl>
          <Form
            layout="vertical"
            initialValues={{ cashEnabled: state.cashEnabled }}
            onFinish={({ cashEnabled }) => save({ cashEnabled })}
          >
            <Form.Item name="cashEnabled" label="Bộ nhận tiền mô phỏng" valuePropName="checked">
              <Switch />
            </Form.Item>
            <SaveButton>Lưu trạng thái nhận tiền</SaveButton>
          </Form>
          {tcnStatus.receivingCash && (
            <Form
              layout="vertical"
              onFinish={({ amount }) => report(actions.recordTcnCash(machineId, amount), 'Đã ghi nhận tiền thử')}
            >
              <NumberField name="amount" label="Tiền thử đưa vào hộp (₫)" min={1} />
              <SaveButton>Ghi nhận tiền thử</SaveButton>
            </Form>
          )}
          <div>
            <Button
              danger
              disabled={state.cashBox === 0}
              onClick={() =>
                confirm(
                  'Xóa hộp tiền',
                  'Số dư hộp tiền mô phỏng sẽ được đặt về 0 ₫. Doanh thu vẫn được lưu từ giao dịch.',
                  () => actions.resetTcnCash(machineId),
                  'Đã đặt hộp tiền về 0 ₫',
                )
              }
            >
              Xóa hộp tiền – Đặt về 0
            </Button>
          </div>
        </div>
      )
    case 'unlock':
    case 'motor': {
      const slots = machineSlots(db, machineId)
      const unlock = operation === 'unlock'
      return (
        <div className="form-flow">
          <Form
            layout="vertical"
            onFinish={({ slotId }: { slotId: string }) => {
              setMotorFeedback(undefined)
              if (unlock) {
                const result = actions.unlockTcnMotor(machineId, slotId)
                report(result, 'Đã mở khóa động cơ mô phỏng')
                if (result.ok) setMotorFeedback({ ok: true, message: 'Động cơ đã được mở khóa.' })
                return
              }
              const result = actions.checkTcnMotor(machineId, slotId)
              const check = report(result, '')
              if (check)
                setMotorFeedback({
                  ok: check.ok,
                  message:
                    'Ô ' +
                    check.code +
                    (check.ok ? ' · Động cơ hoạt động bình thường' : ' · Phát hiện lỗi động cơ'),
                })
            }}
          >
            <Form.Item name="slotId" label="Ô hàng" rules={[{ required: true, message: 'Chọn ô hàng.' }]}>
              <Select
                options={slots.map((slot) => ({
                  value: slot.id,
                  label: slot.code + (state.unlockedSlots.includes(slot.id) ? ' · Đã mở khóa' : ''),
                }))}
                onChange={() => setMotorFeedback(undefined)}
              />
            </Form.Item>
            <SaveButton>{unlock ? 'Mở khóa động cơ' : 'Kiểm tra động cơ'}</SaveButton>
          </Form>
          {motorFeedback && (
            <Alert showIcon type={motorFeedback.ok ? 'success' : 'error'} title={motorFeedback.message} />
          )}
        </div>
      )
    }
    case 'board':
      return (
        <Form layout="vertical" initialValues={{ board: state.board }} onFinish={({ board }) => save({ board })}>
          <Form.Item name="board" label="Loại bo mạch">
            <Select options={Object.entries(tcnBoardLabels).map(([value, label]) => ({ value, label }))} />
          </Form.Item>
          <SaveButton />
        </Form>
      )
    case 'network':
      return (
        <Form
          layout="vertical"
          initialValues={state.network}
          onFinish={(network) => save({ network: { ...state.network, ...network } })}
        >
          <TcnNetworkFields />
          <SaveButton />
        </Form>
      )
    case 'clock':
      return (
        <Form layout="vertical" initialValues={state.clock} onFinish={(clock) => save({ clock })}>
          <MachineClock clock={state.clock} />
          <TcnClockFields />
          <SaveButton />
        </Form>
      )
    case 'password':
      return <PasswordForm machine={machine} />
    case 'backup':
      return (
        <div className="form-flow">
          <p>
            Tải tệp JSON chứa cấu hình mô phỏng của {machine.code}, gồm bo mạch, mạng, đồng hồ và phương thức thanh
            toán.
          </p>
          <div>
            <Button type="primary" onClick={() => downloadConfig(machine)}>
              Tải cấu hình JSON
            </Button>
          </div>
        </div>
      )
    case 'admin':
      return (
        <div className="form-flow">
          <p>
            Xóa tiền trong hộp, hàng chờ, nhật ký, kết quả kiểm tra và trạng thái mở khóa của máy đang chọn. Giao
            dịch, tồn kho và cấu hình máy được giữ lại.
          </p>
          <div>
            <Button
              danger
              onClick={() =>
                confirm(
                  'Xóa dữ liệu vận hành TCN',
                  'Xác nhận xóa dữ liệu vận hành mô phỏng của ' + machine.code + '.',
                  () => actions.clearTcnData(machineId, 'ADMIN'),
                  'Đã xóa dữ liệu vận hành',
                )
              }
            >
              Xóa dữ liệu máy
            </Button>
          </div>
        </div>
      )
    case 'software':
      return (
        <Form
          layout="vertical"
          initialValues={{ softwareVersion: state.softwareVersion }}
          onFinish={({ softwareVersion }) => save({ softwareVersion }, 'Đã cập nhật phiên bản mô phỏng')}
        >
          <p className="flow-note">
            Phiên bản đang ghi nhận <strong>{state.softwareVersion}</strong>
          </p>
          <TextField name="softwareVersion" label="Phiên bản phần mềm" />
          <SaveButton>Cập nhật phiên bản</SaveButton>
        </Form>
      )
    case 'advertising':
      return (
        <div className="form-flow">
          {state.adImage && (
            <img
              className="tcn-preview"
              src={state.adImage}
              alt="Ảnh quảng cáo trên máy"
              referrerPolicy="no-referrer"
            />
          )}
          <Form
            layout="vertical"
            initialValues={{ adImage: state.adImage }}
            onFinish={({ adImage }) => save({ adImage: adImage?.trim() ?? '' })}
          >
            <Form.Item
              name="adImage"
              label="Đường dẫn ảnh quảng cáo"
              extra="Dùng liên kết HTTPS. Để trống để gỡ ảnh."
            >
              <Input type="url" />
            </Form.Item>
            <SaveButton>Lưu ảnh quảng cáo</SaveButton>
          </Form>
        </div>
      )
    case 'support':
      return (
        <div className="form-flow">
          <p>
            Phiên hỗ trợ mô phỏng <strong>{state.supportActive ? 'đang mở' : 'đã đóng'}</strong>
          </p>
          <div className="inline-actions">
            <Button
              type="primary"
              onClick={() =>
                report(
                  actions.setTcnSupport(machineId, !state.supportActive),
                  state.supportActive ? 'Đã đóng phiên hỗ trợ' : 'Đã mở phiên hỗ trợ',
                )
              }
            >
              {state.supportActive ? 'Đóng phiên hỗ trợ' : 'Mở phiên hỗ trợ'}
            </Button>
            <Button
              danger
              disabled={!state.supportActive}
              onClick={() =>
                confirm(
                  'Xóa dữ liệu qua phiên hỗ trợ',
                  'Xác nhận xóa tiền hộp, hàng chờ, nhật ký và dữ liệu chẩn đoán mô phỏng của ' +
                    machine.code +
                    '.',
                  () => actions.clearTcnData(machineId, 'REMOTE'),
                  'Đã xóa dữ liệu vận hành',
                )
              }
            >
              Xóa dữ liệu qua hỗ trợ
            </Button>
          </div>
        </div>
      )
    case 'diagnostics':
      return (
        <div className="form-flow">
          <div>
            <Button type="primary" onClick={() => report(actions.diagnoseTcn(machineId), 'Đã tự kiểm tra máy')}>
              Chạy tự kiểm tra
            </Button>
          </div>
          {state.lastDiagnosis && (
            <>
              <p>Lần kiểm tra gần nhất {dateTime(state.lastDiagnosis.at)}</p>
              <ul className="tcn-log">
                {state.lastDiagnosis.checks.map((check) => (
                  <li key={check.label}>
                    <strong>{check.label}</strong>{' '}
                    <Tag color={check.ok ? 'success' : 'error'}>{check.ok ? 'Đạt' : 'Cần kiểm tra'}</Tag>
                    <p>{check.detail}</p>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )
    case 'log':
      return state.events.length ? (
        <ul className="tcn-log">
          {state.events.map((event) => (
            <li key={event.id}>
              <strong>{event.action}</strong>
              <p>
                <time dateTime={event.at}>{dateTime(event.at)}</time> · {event.detail}
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <Empty description="Máy chưa có nhật ký vận hành" image={Empty.PRESENTED_IMAGE_SIMPLE} />
      )
    case 'exit':
      return (
        <div className="form-flow">
          <p>
            Ứng dụng trên máy mô phỏng <strong>{state.running ? 'đang chạy' : 'đã thoát'}</strong>. Bạn có thể mở
            lại tại đây để tiếp tục mô phỏng mua hàng.
          </p>
          <div>
            <Button
              danger={state.running}
              onClick={() => {
                if (state.running)
                  confirm(
                    'Thoát ứng dụng trên máy',
                    'Tạm dừng mua hàng mô phỏng cho máy ' + machine.code + '.',
                    () => actions.setTcnRunning(machineId, false),
                    'Đã thoát ứng dụng trên máy',
                  )
                else report(actions.setTcnRunning(machineId, true), 'Đã mở lại ứng dụng trên máy')
              }}
            >
              {state.running ? 'Thoát ứng dụng' : 'Mở lại ứng dụng'}
            </Button>
          </div>
          <Link to={'/machines/' + machineId + '/simulator'}>Xem màn hình mua hàng</Link>
        </div>
      )
  }
}
