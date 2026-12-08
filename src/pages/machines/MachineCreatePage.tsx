import { PageHeader } from '../../components/common/PageHeader'
import { MachineWizard } from '../../components/machines/MachineWizard'
export default function MachineCreatePage() {
  return (
    <>
      <PageHeader
        title="Lắp đặt máy mới"
        description="Thiết lập và tự kiểm tra cấu hình máy bán hàng qua 7 bước."
      />
      <MachineWizard />
    </>
  )
}
