import { Button, Form, Input } from 'antd'
import { getTcnState } from '../../services/tcnService'
import { useAppStore } from '../../stores/useAppStore'
import type { Machine } from '../../types/machine'
import { useAction } from '../common/ConfirmDialog'
import { MachineAdImage } from './MachineAdImage'

export function MachineAdvertising({ machine }: { machine: Machine }) {
  const { adImage } = getTcnState(machine)
  const { report } = useAction()
  return (
    <div className="form-flow">
      {adImage ? <MachineAdImage key={adImage} src={adImage} showError /> : <p>Máy chưa có ảnh quảng cáo.</p>}
      <Form<{ adImage?: string }>
        layout="vertical"
        initialValues={{ adImage }}
        onFinish={({ adImage }) => {
          const url = adImage?.trim() ?? ''
          report(
            useAppStore.getState().saveTcnConfig(machine.id, { adImage: url }),
            url ? 'Đã lưu ảnh quảng cáo' : 'Đã gỡ ảnh quảng cáo',
          )
        }}
      >
        <Form.Item
          name="adImage"
          label="Đường dẫn ảnh quảng cáo"
          extra="Dùng liên kết HTTPS. Để trống rồi lưu để gỡ ảnh khỏi máy."
        >
          <Input placeholder="https://example.com/quang-cao.png" inputMode="url" />
        </Form.Item>
        <Button htmlType="submit" type="primary">
          Lưu ảnh quảng cáo
        </Button>
      </Form>
    </div>
  )
}
