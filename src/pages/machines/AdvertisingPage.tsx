import { Select } from 'antd'
import { useSearchParams } from 'react-router-dom'
import { LinkButton } from '../../components/common/LinkButton'
import { PageHeader } from '../../components/common/PageHeader'
import { EmptyState } from '../../components/common/EmptyState'
import { MachineAdvertising } from '../../components/machines/MachineAdvertising'
import { useAppStore } from '../../stores/useAppStore'

export default function AdvertisingPage() {
  const machines = useAppStore((s) => s.db.machines)
  const [params, setParams] = useSearchParams()
  const machine = machines.find(({ id }) => id === params.get('machine')) ?? machines[0]

  return (
    <div className="page-stack">
      <PageHeader
        title="Quảng cáo"
        description="Cấu hình ảnh cho từng máy và xem cách ảnh hiển thị trên màn hình mua hàng mô phỏng."
        actions={
          machine && <LinkButton to={'/machines/' + machine.id + '/simulator'}>Xem màn hình máy</LinkButton>
        }
      />
      <section className="panel panel-pad form-flow">
        {machine ? (
          <>
            <Select
              aria-label="Chọn máy bán hàng"
              value={machine.id}
              onChange={(id) => setParams({ machine: id }, { replace: true })}
              options={machines.map(({ id, code, location }) => ({ value: id, label: code + ' · ' + location }))}
              showSearch={{ optionFilterProp: 'label' }}
              className="full-width"
            />
            <MachineAdvertising key={machine.id} machine={machine} />
          </>
        ) : (
          <EmptyState description="Chưa có máy để cấu hình quảng cáo." />
        )}
      </section>
    </div>
  )
}
