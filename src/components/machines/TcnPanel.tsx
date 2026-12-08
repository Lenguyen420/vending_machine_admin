import { Alert, Button, Drawer, Empty, Input, Tag } from 'antd'
import { SearchOutlined } from '@ant-design/icons'
import { useState } from 'react'
import { getTcnState, getTcnStatus } from '../../services/tcnService'
import type { Machine } from '../../types/machine'
import { tcnBoardLabels } from '../../static/status'
import { TcnOperation } from './TcnOperation'
import '../../css/tcn.css'

const groups = [
  {
    title: 'Doanh thu và hộp tiền',
    items: [
      { key: 'revenue', code: '01', title: 'Thông tin doanh thu' },
      { key: 'cash', code: '07', title: 'Hộp tiền' },
    ],
  },
  {
    title: 'Hàng hóa và giá',
    items: [
      { key: 'products', code: '02', title: 'Thông tin sản phẩm', tab: 'shelves' },
      { key: 'price', code: '03', title: 'Cài giá sản phẩm', tab: 'shelves' },
    ],
  },
  {
    title: 'Phần cứng',
    items: [
      { key: 'unlock', code: '04', title: 'Mở khóa động cơ' },
      { key: 'motor', code: '05', title: 'Kiểm tra động cơ' },
      { key: 'board', code: '25', title: 'Bộ điều khiển' },
    ],
  },
  {
    title: 'Kết nối và thanh toán',
    items: [
      { key: 'visa', code: '26', alias: '16', title: 'Thanh toán ví (Visa)', tab: 'payment' },
      { key: 'network', code: '37', alias: '17', title: 'Cài kết nối mạng' },
      { key: 'clock', code: '38', alias: '18', title: 'Cài đặt thời gian' },
    ],
  },
  {
    title: 'Bảo mật và quản trị',
    items: [
      { key: 'password', code: '21', title: 'Thay đổi mật khẩu' },
      { key: 'backup', code: '29', title: 'Sao lưu cấu hình' },
      { key: 'admin', code: '23', title: 'Admin – Xóa dữ liệu' },
    ],
  },
  {
    title: 'Hệ thống',
    items: [
      { key: 'software', code: '22', title: 'Cập nhật phần mềm' },
      { key: 'advertising', code: '24', title: 'Quảng cáo & hình ảnh' },
      { key: 'support', code: '30', title: 'Hỗ trợ từ xa – Xóa dữ liệu' },
      { key: 'diagnostics', code: '28', title: 'Tự kiểm tra máy' },
      { key: 'log', code: '27', title: 'Nhật ký máy' },
      { key: 'exit', code: '26', title: 'Thoát ứng dụng' },
    ],
  },
] as const

type Item = (typeof groups)[number]['items'][number]
export type TcnOperationKey = Exclude<Item['key'], 'products' | 'price' | 'visa'>

const normalize = (value: string) =>
  value.trim().toLocaleLowerCase('vi').normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd')

export function TcnPanel({ machine, onTab }: { machine: Machine; onTab: (tab: string) => void }) {
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<Item>()
  const state = getTcnState(machine)
  const status = getTcnStatus(machine)
  const search = normalize(query)
  const visibleGroups = groups
    .map((group) => ({
      title: group.title,
      items: group.items.filter((item) =>
        [
          item.title,
          group.title,
          item.code,
          'alias' in item ? item.alias : '',
          item.key === 'cash' ? 'Xóa hộp tiền' : '',
        ].some((value) => normalize(value).includes(search)),
      ),
    }))
    .filter((group) => group.items.length)

  return (
    <div className="tcn-panel">
      <header className="tcn-heading">
        <div>
          <h2>Điều khiển TCN</h2>
          <p>Các thao tác áp dụng cho {machine.code} trong chế độ mô phỏng.</p>
        </div>
        <Button onClick={() => setSelected({ key: 'diagnostics', code: '28', title: 'Tự kiểm tra máy' })}>
          Tự kiểm tra máy
        </Button>
      </header>
      {status.defaultPassword && (
        <Alert
          showIcon
          type="warning"
          title="Máy đang sử dụng mật khẩu mặc định"
          action={
            <Button
              size="small"
              onClick={() => setSelected({ key: 'password', code: '21', title: 'Thay đổi mật khẩu' })}
            >
              Đổi mật khẩu
            </Button>
          }
        />
      )}
      <dl className="detail-list tcn-status">
        <div>
          <dt>Bo mạch</dt>
          <dd>{tcnBoardLabels[state.board]}</dd>
        </div>
        <div>
          <dt>Nhận tiền</dt>
          <dd>{status.receivingCash ? 'Đang nhận' : 'Không nhận'}</dd>
        </div>
        <div>
          <dt>Máy chủ</dt>
          <dd>{status.connected ? 'Đã kết nối' : 'Mất kết nối'}</dd>
        </div>
        <div>
          <dt>Hàng chờ</dt>
          <dd>{status.pending} thao tác</dd>
        </div>
        <div>
          <dt>Ứng dụng máy</dt>
          <dd>{state.running ? 'Đang chạy' : 'Đã thoát'}</dd>
        </div>
      </dl>
      <Input
        allowClear
        prefix={<SearchOutlined />}
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Tìm theo số hoặc tên mục"
        aria-label="Tìm chức năng TCN"
      />
      {visibleGroups.length ? (
        visibleGroups.map((group) => (
          <section key={group.title}>
            <h3>{group.title}</h3>
            <div className="tcn-actions">
              {group.items.map((item) => (
                <button
                  type="button"
                  className="tcn-action"
                  key={item.key}
                  onClick={() => ('tab' in item ? onTab(item.tab) : setSelected(item))}
                >
                  <Tag>{item.code}</Tag>
                  <span>{item.title}</span>
                </button>
              ))}
            </div>
          </section>
        ))
      ) : (
        <Empty description="Không tìm thấy chức năng" image={Empty.PRESENTED_IMAGE_SIMPLE} />
      )}
      {selected && !('tab' in selected) && (
        <Drawer
          title={selected.code + ' · ' + selected.title}
          size={520}
          open
          onClose={() => setSelected(undefined)}
        >
          <TcnOperation key={selected.key} operation={selected.key} machine={machine} />
        </Drawer>
      )}
    </div>
  )
}
