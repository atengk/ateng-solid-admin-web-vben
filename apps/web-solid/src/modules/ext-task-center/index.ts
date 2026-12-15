import type { SolidModuleDescriptor } from '#/extensions/types';

import { registerExtTaskCenterBridge } from './composables/use-task-center';

/**
 * 异步任务中心 VBen 生态端模块自注册描述符（零外部自研组件库与零核心静态依赖）：
 * 向核心运行时桥接注入异步提交与三模上传委托，并注册顶栏 `header-right` 壳位入口（`order: 15`）。
 *
 * @author Ateng
 * @since 2026-12-15
 */
registerExtTaskCenterBridge();

const extTaskCenterModuleDescriptor: SolidModuleDescriptor = {
  id: 'task-center',
  name: '异步任务中心',
  slots: [
    {
      key: 'task-center-drawer-entry',
      label: '异步任务中心',
      loader: () => import('./components/task-center-drawer-slot.vue'),
      order: 15,
      target: 'header-right',
    },
  ],
};

export default extTaskCenterModuleDescriptor;
