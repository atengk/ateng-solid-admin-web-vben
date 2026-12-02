import type { VbenFormSchema } from '#/adapter/form';
import type { MenuTreeVO } from '#/api';

import { z } from '#/adapter/form';

import {
  EXTERNAL_URL_PATTERN,
  findMenuNodeById,
  PERMS_PATTERN,
  ROOT_MENU_ID,
  ROUTE_NAME_PATTERN,
} from './menu-helper';

/**
 * 菜单新增/编辑动态联动表单 Schema 构造器（覆盖目录 M、内页菜单 C、外链菜单、按钮权限 F 四态动态校验）。
 *
 * @author Ateng
 * @since 2026-11-29
 */

/** 菜单动态 Schema 构造所需的响应式读取上下文 */
export interface MenuFormSchemaContext {
  /** 获取最新全量菜单树（用于校验按钮 F 的父节点是否为页面菜单 C） */
  getMenuTree: () => readonly MenuTreeVO[];
}

/**
 * 构建 `useVbenForm` 动态菜单 Schema 定义列表。
 *
 * @param ctx 菜单树上下文读取器
 * @returns VBen Form Schema 配置数组
 */
export function createMenuFormSchema(
  ctx: MenuFormSchemaContext,
): VbenFormSchema[] {
  return [
    {
      component: 'RadioGroup',
      defaultValue: 'M',
      fieldName: 'menuType',
      label: '节点类型',
      rules: z.enum(['M', 'C', 'F'], '请选择节点类型'),
    },
    {
      component: 'TreeSelect',
      defaultValue: ROOT_MENU_ID,
      dependencies: {
        resolve: ({ values }) => {
          const isButton = values.menuType === 'F';
          return {
            rules: z
              .string(
                isButton ? '按钮权限必须挂载在页面菜单下' : '请选择上级节点',
              )
              .trim()
              .superRefine((val, issueCtx) => {
                if (!isButton) {
                  if (!val) {
                    issueCtx.addIssue({
                      code: 'custom',
                      message: '请选择上级节点',
                    });
                  }
                  return;
                }
                if (!val || val === ROOT_MENU_ID) {
                  issueCtx.addIssue({
                    code: 'custom',
                    message: '按钮权限必须挂载在页面菜单下',
                  });
                  return;
                }
                const parentNode = findMenuNodeById(ctx.getMenuTree(), val);
                if (parentNode && parentNode.menuType !== 'C') {
                  issueCtx.addIssue({
                    code: 'custom',
                    message: '按钮权限仅允许挂载在页面菜单（C）下',
                  });
                }
              }),
          };
        },
        triggerFields: ['menuType'],
      },
      fieldName: 'parentId',
      label: '上级节点',
    },
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        'data-testid': 'menu-form-title',
        maxlength: 50,
        placeholder: '请输入 1~50 个字符',
      },
      defaultValue: '',
      fieldName: 'title',
      label: '显示名称',
      rules: z
        .string('请输入显示名称')
        .trim()
        .min(1, '显示名称长度须在 1~50 个字符之间')
        .max(50, '显示名称长度须在 1~50 个字符之间'),
    },
    {
      component: 'MenuIconPicker',
      componentProps: {
        allowClear: true,
        originalIcon: '',
        placeholder: '点击检索或输入图标名称（如 Setting / lucide:shield）',
      },
      defaultValue: '',
      dependencies: {
        resolve: ({ values }) => ({
          if: values.menuType !== 'F',
        }),
        triggerFields: ['menuType'],
      },
      fieldName: 'icon',
      label: '菜单图标',
      rules: z
        .string()
        .trim()
        .max(64, '图标标识长度不能超过 64 个字符')
        .nullish(),
    },
    {
      component: 'Switch',
      componentProps: {
        checkedChildren: '外链',
        class: 'w-auto',
        'data-testid': 'menu-form-external',
        unCheckedChildren: '内页',
      },
      defaultValue: false,
      dependencies: {
        resolve: ({ values }) => ({
          if: values.menuType === 'C',
        }),
        triggerFields: ['menuType'],
      },
      fieldName: 'isExternal',
      label: '外链菜单',
    },
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        class: 'font-mono',
        'data-testid': 'menu-form-path',
        maxlength: 255,
        placeholder: '例如 /system',
      },
      defaultValue: '',
      dependencies: {
        resolve: ({ values }) => {
          const menuType = values.menuType;
          const isExternal = Boolean(values.isExternal);
          if (menuType === 'F') {
            return { if: false };
          }
          const isExternalMenu = menuType === 'C' && isExternal;
          let pathPlaceholder = '例如 /system/dept';
          if (isExternalMenu) {
            pathPlaceholder = '请输入 https:// 开头的完整外部链接';
          } else if (menuType === 'M') {
            pathPlaceholder = '例如 /system';
          }
          return {
            componentProps: {
              allowClear: true,
              class: 'font-mono',
              'data-testid': 'menu-form-path',
              maxlength: 255,
              placeholder: pathPlaceholder,
            },
            if: true,
            rules: z
              .string('请输入路由路径或外链地址（不超过 255 个字符）')
              .trim()
              .min(1, '请输入路由路径或外链地址（不超过 255 个字符）')
              .max(255, '请输入路由路径或外链地址（不超过 255 个字符）')
              .refine(
                (val) => !isExternalMenu || EXTERNAL_URL_PATTERN.test(val),
                '外链地址必须以 http:// 或 https:// 开头',
              ),
          };
        },
        triggerFields: ['menuType', 'isExternal'],
      },
      fieldName: 'path',
      label: '路由路径',
    },
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        class: 'font-mono',
        'data-testid': 'menu-form-name',
        maxlength: 64,
        placeholder: 'PascalCase 组件标识，例如 SysDept',
      },
      defaultValue: '',
      dependencies: {
        resolve: ({ values }) => ({
          if: values.menuType === 'C' && !values.isExternal,
          rules: z
            .string('路由组件名须为大驼峰 PascalCase（如 SysDept）')
            .trim()
            .min(1, '路由组件名须为大驼峰 PascalCase（如 SysDept）')
            .max(64, '路由组件名须为大驼峰 PascalCase（如 SysDept）')
            .regex(
              ROUTE_NAME_PATTERN,
              '路由组件名须为大驼峰 PascalCase（如 SysDept）',
            ),
        }),
        triggerFields: ['menuType', 'isExternal'],
      },
      fieldName: 'name',
      label: '路由名称',
    },
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        class: 'font-mono',
        'data-testid': 'menu-form-component',
        maxlength: 255,
        placeholder: 'views 相对路径，例如 system/dept/index',
      },
      defaultValue: '',
      dependencies: {
        resolve: ({ values }) => ({
          if: values.menuType === 'C' && !values.isExternal,
          rules: z
            .string('请输入前端视图组件路径（如 system/dept/index）')
            .trim()
            .min(1, '请输入前端视图组件路径（如 system/dept/index）')
            .max(255, '请输入前端视图组件路径（如 system/dept/index）'),
        }),
        triggerFields: ['menuType', 'isExternal'],
      },
      fieldName: 'component',
      label: '组件路径',
    },
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        class: 'font-mono',
        'data-testid': 'menu-form-redirect',
        maxlength: 255,
        placeholder: '可选默认重定向路径，如 /system/user',
      },
      defaultValue: '',
      dependencies: {
        resolve: ({ values }) => ({
          if: values.menuType === 'M',
        }),
        triggerFields: ['menuType'],
      },
      fieldName: 'redirect',
      label: '默认跳转',
    },
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        class: 'font-mono',
        'data-testid': 'menu-form-perms',
        maxlength: 100,
        placeholder: '三段式小写格式，如 system:dept:list',
      },
      defaultValue: '',
      dependencies: {
        resolve: ({ values }) => {
          const menuType = values.menuType;
          if (menuType === 'M') {
            return { if: false };
          }
          if (menuType === 'F') {
            return {
              if: true,
              rules: z
                .string('按钮权限节点必须填写权限标识')
                .trim()
                .min(1, '按钮权限节点必须填写权限标识')
                .max(100, '权限标识长度不能超过 100 个字符')
                .regex(
                  PERMS_PATTERN,
                  '权限标识须为三段式小写格式（如 system:dept:create）',
                ),
            };
          }
          return {
            if: true,
            rules: z
              .string()
              .trim()
              .refine(
                (val) => !val || (val.length <= 100 && PERMS_PATTERN.test(val)),
                '权限标识须为三段式小写格式（如 system:dept:create）',
              )
              .nullish(),
          };
        },
        triggerFields: ['menuType'],
      },
      fieldName: 'perms',
      label: '权限标识',
    },
    {
      component: 'InputNumber',
      componentProps: {
        class: 'w-full tabular-nums',
        'data-testid': 'menu-form-sort',
        max: 9999,
        min: 0,
        precision: 0,
      },
      defaultValue: 0,
      fieldName: 'sort',
      label: '显示排序',
      rules: z
        .number('请输入显示排序（0~9999 整数）')
        .int('显示排序须为整数')
        .min(0, '显示排序不能小于 0')
        .max(9999, '显示排序不能大于 9999'),
    },
    {
      component: 'DictRadioGroup',
      componentProps: {
        dictType: 'visibleStatus',
        valueType: 'number',
      },
      defaultValue: 0,
      dependencies: {
        resolve: ({ values }) => ({
          if: values.menuType !== 'F',
        }),
        triggerFields: ['menuType'],
      },
      fieldName: 'visible',
      label: '侧栏显隐',
    },
    {
      component: 'Switch',
      componentProps: {
        checkedChildren: '缓存',
        class: 'w-auto',
        'data-testid': 'menu-form-keep-alive',
        unCheckedChildren: '不缓存',
      },
      defaultValue: true,
      dependencies: {
        resolve: ({ values }) => ({
          if: values.menuType === 'C' && !values.isExternal,
        }),
        triggerFields: ['menuType', 'isExternal'],
      },
      fieldName: 'keepAlive',
      label: '页面缓存',
    },
    {
      component: 'DictRadioGroup',
      componentProps: {
        dictType: 'commonStatus',
        valueType: 'number',
      },
      defaultValue: 0,
      fieldName: 'status',
      label: '菜单状态',
    },
    {
      component: 'Switch',
      defaultValue: false,
      fieldName: 'platformOnly',
      label: '平台专属',
      labelClass: 'self-start',
    },
  ];
}
