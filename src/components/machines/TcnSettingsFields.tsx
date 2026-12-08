import { Form, Input, InputNumber, Select } from 'antd'
import { validTcnIp, validTcnServer } from '../../services/tcnService'
import { SelectField } from '../common/FormFields'

const minutesToMs = 60_000
const vietnamTimeZone = 'Asia/Ho_Chi_Minh'
const timeZones = [...new Set([vietnamTimeZone, 'UTC', ...Intl.supportedValuesOf('timeZone')])].map(
  (timeZone) => ({
    value: timeZone,
    label: timeZone === vietnamTimeZone ? 'Việt Nam (UTC+07:00)' : timeZone,
  }),
)

export function TcnNetworkFields() {
  return (
    <div className="form-grid">
      <SelectField
        name="mode"
        label="Cấp địa chỉ IP"
        options={[
          { value: 'DHCP', label: 'Tự động (DHCP)' },
          { value: 'STATIC', label: 'IP tĩnh' },
        ]}
      />
      <Form.Item noStyle shouldUpdate={(before, after) => before.mode !== after.mode}>
        {({ getFieldValue }) =>
          getFieldValue('mode') === 'STATIC' && (
            <Form.Item
              name="ip"
              label="Địa chỉ IPv4"
              rules={[
                {
                  validator: (_, value: string | undefined) =>
                    value && validTcnIp(value.trim())
                      ? Promise.resolve()
                      : Promise.reject(new Error('Nhập địa chỉ IPv4 hợp lệ.')),
                },
              ]}
            >
              <Input placeholder="192.168.1.100" inputMode="decimal" />
            </Form.Item>
          )
        }
      </Form.Item>
      <Form.Item
        name="server"
        label="Địa chỉ máy chủ"
        rules={[
          {
            validator: (_, value: string | undefined) =>
              !value?.trim() || validTcnServer(value.trim())
                ? Promise.resolve()
                : Promise.reject(new Error('Nhập URL bắt đầu bằng http:// hoặc https://.')),
          },
        ]}
      >
        <Input placeholder="https://may-chu.example" inputMode="url" />
      </Form.Item>
    </div>
  )
}

export function TcnClockFields() {
  return (
    <div className="form-grid">
      <Form.Item name="timeZone" label="Múi giờ" rules={[{ required: true, message: 'Chọn múi giờ.' }]}>
        <Select showSearch={{ optionFilterProp: 'label' }} options={timeZones} />
      </Form.Item>
      <Form.Item
        name="offsetMs"
        label="Điều chỉnh đồng hồ (phút)"
        extra="Giá trị âm làm đồng hồ chậm hơn giờ trình duyệt. Nhập 0 để đồng bộ."
        getValueProps={(offset: number = 0) => ({ value: offset / minutesToMs })}
        normalize={(minutes: number | null) => (minutes ?? 0) * minutesToMs}
      >
        <InputNumber className="full-width" precision={0} />
      </Form.Item>
    </div>
  )
}
