import type { SolidModuleDescriptor } from '#/extensions';

/**
 * 轻量审批工作流 VBen 生态端扩展模块自注册描述符（纯 VBen 生态、零自研底座组件包、零第三方图库，四页均由动态菜单挂载）。
 *
 * @author Ateng
 * @since 2026-12-15
 */
const extWorkflowModuleDescriptor: SolidModuleDescriptor = {
  id: 'workflow',
  name: '审批中心',
};

export default extWorkflowModuleDescriptor;
