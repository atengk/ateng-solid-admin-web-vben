import type {
  CommonStatus,
  MenuSaveRequest,
  MenuTreeVO,
  MenuType,
  VisibleStatus,
} from '#/api';

import { collectTreeSubtreeIds, toCompatibleMenuIcon } from '#/utils';

/**
 * 菜单权限树管理纯逻辑辅助函数（节点父级约束、类型升降级保护、平台专属继承、图标双端兼容及载荷清洗）。
 *
 * @author Ateng
 * @since 2026-11-29
 */

/** 菜单顶级虚拟根节点主键 */
export const ROOT_MENU_ID = '0';

const ROOT_MENU_LABEL = '顶级菜单（根目录）';

/** 前端页面路由组件名称校验正则（大驼峰 PascalCase） */
export const ROUTE_NAME_PATTERN = /^[A-Z][A-Za-z0-9]*$/;

/** 三段式权限标识校验正则（小写冒号分隔） */
export const PERMS_PATTERN =
  /^[a-z][a-z0-9-]*:[a-z][a-z0-9-]*:[a-z][a-z0-9-*]*$/;

/** 外部链接地址校验正则 */
export const EXTERNAL_URL_PATTERN = /^https?:\/\/.+/;

/** 菜单节点类型中文展示映射 */
export const MENU_TYPE_LABEL_MAP: Record<MenuType, string> = {
  C: '菜单',
  F: '按钮',
  M: '目录',
};

/** 菜单节点类型 Tag 语义色映射 */
export const MENU_TYPE_TAG_COLOR: Record<
  MenuType,
  'default' | 'processing' | 'success'
> = {
  C: 'success',
  F: 'default',
  M: 'processing',
};

/** 菜单节点类型单选选项列表 */
export const MENU_TYPE_OPTIONS: Array<{ label: string; value: MenuType }> = [
  { label: '目录', value: 'M' },
  { label: '菜单', value: 'C' },
  { label: '按钮', value: 'F' },
];

/** 上级菜单树选择器节点模型 */
export interface MenuParentSelectorOption {
  /** 下级节点集合 */
  children: MenuParentSelectorOption[];
  /** 是否禁用选择 */
  disabled: boolean;
  /** 节点主键（顶级虚拟根为 `'0'`） */
  id: string;
  /** 节点展示标题 */
  label: string;
  /** 节点类型 */
  menuType: MenuType;
  /** 是否仅平台专属 */
  platformOnly: boolean;
}

/** 菜单表单内部编辑草稿模型 */
export interface MenuFormDraft {
  /** 前端视图组件路径 */
  component: string;
  /** 图标名称（原始或 Iconify 字符串） */
  icon: string;
  /** 菜单主键（编辑态有值） */
  id?: string;
  /** 是否为外部链接 */
  isExternal: boolean;
  /** 是否开启 KeepAlive 页面缓存 */
  keepAlive: boolean;
  /** 节点类型 */
  menuType: MenuType;
  /** 抽屉操作模式 */
  mode: 'create' | 'edit';
  /** 路由组件名（PascalCase） */
  name: string;
  /** 父节点主键 */
  parentId: string;
  /** 路由地址或外链地址 */
  path: string;
  /** 三段式权限标识 */
  perms: string;
  /** 是否仅平台默认租户可见维护 */
  platformOnly: boolean;
  /** 目录默认重定向路径 */
  redirect: string;
  /** 显示排序 */
  sort: number;
  /** 启停状态 */
  status: CommonStatus;
  /** 菜单或按钮显示名称 */
  title: string;
  /** 侧栏显隐状态 */
  visible: VisibleStatus;
}

/**
 * 在菜单树中按主键查找目标节点。
 *
 * @param nodes 菜单树集合
 * @param targetId 目标节点主键
 * @returns 匹配的节点对象；未命中或传 `'0'` 时返回 `undefined`
 */
export function findMenuNodeById(
  nodes: readonly MenuTreeVO[],
  targetId?: null | string,
): MenuTreeVO | undefined {
  const trimmed = targetId?.trim();
  if (!trimmed || trimmed === ROOT_MENU_ID) {
    return undefined;
  }
  for (const item of nodes) {
    if (item.id === trimmed) {
      return item;
    }
    if (item.children?.length) {
      const matched = findMenuNodeById(item.children, trimmed);
      if (matched) {
        return matched;
      }
    }
  }
  return undefined;
}

/**
 * 构造不同节点类型（M/C/F）对应的合法上级菜单树选择器选项。
 * - `M`/`C` 仅允许挂在顶级根 `'0'` 或目录 `'M'` 节点下；
 * - `F` 仅允许挂在页面菜单 `'C'` 下（目录 `'M'` 仅作为层级路径展示并禁用选择）。
 *
 * @param nodes 完整菜单树集合
 * @param menuType 当前选择节点类型
 * @param editingMenuId 当前编辑态自身主键（自动禁用自身及子树防自环）
 * @returns 适配 `antdv-next` `TreeSelect` 的父节点树列表
 */
export function buildMenuParentOptions(
  nodes: readonly MenuTreeVO[],
  menuType: MenuType,
  editingMenuId?: null | string,
): MenuParentSelectorOption[] {
  const forbiddenIds = collectTreeSubtreeIds(nodes, editingMenuId);

  if (menuType === 'F') {
    const mapForButton = (
      items: readonly MenuTreeVO[],
    ): MenuParentSelectorOption[] =>
      items
        .filter((item) => item.menuType !== 'F')
        .map((item) => ({
          children:
            item.menuType === 'C' ? [] : mapForButton(item.children ?? []),
          disabled: item.menuType !== 'C' || forbiddenIds.has(item.id),
          id: item.id,
          label: item.title,
          menuType: item.menuType,
          platformOnly: item.platformOnly,
        }));
    return mapForButton(nodes);
  }

  const mapDirectoryOnly = (
    items: readonly MenuTreeVO[],
  ): MenuParentSelectorOption[] =>
    items
      .filter((item) => item.menuType === 'M')
      .map((item) => ({
        children: mapDirectoryOnly(item.children ?? []),
        disabled: forbiddenIds.has(item.id),
        id: item.id,
        label: item.title,
        menuType: item.menuType,
        platformOnly: item.platformOnly,
      }));

  return [
    {
      children: [],
      disabled: false,
      id: ROOT_MENU_ID,
      label: ROOT_MENU_LABEL,
      menuType: 'M',
      platformOnly: false,
    },
    ...mapDirectoryOnly(nodes),
  ];
}

/**
 * 根据节点既有直接子节点拓扑计算编辑态允许保留或变更的节点类型集合（对齐后端降级保护）。
 *
 * @param node 菜单树中的当前编辑节点
 * @returns 允许选择的节点类型列表
 */
export function getAllowedMenuTypesForEdit(
  node?: MenuTreeVO | null,
): MenuType[] {
  const children = node?.children ?? [];
  if (children.length === 0) {
    return ['M', 'C', 'F'];
  }
  const hasDirOrMenu = children.some(
    (item) => item.menuType === 'M' || item.menuType === 'C',
  );
  const hasButton = children.some((item) => item.menuType === 'F');
  if (hasDirOrMenu && !hasButton) {
    return ['M'];
  }
  if (hasButton && !hasDirOrMenu) {
    return ['C'];
  }
  return node ? [node.menuType] : ['M', 'C', 'F'];
}

/**
 * 检查目标父节点（或其任意祖先节点）是否标记为平台专属（平台专属分支下强制继承且禁降级）。
 *
 * @param nodes 完整菜单树
 * @param parentId 父节点主键
 * @returns 若父链存在平台专属标识返回 `true`
 */
export function isMenuParentPlatformOnly(
  nodes: readonly MenuTreeVO[],
  parentId?: null | string,
): boolean {
  const trimmed = parentId?.trim();
  if (!trimmed || trimmed === ROOT_MENU_ID) {
    return false;
  }

  const walk = (
    items: readonly MenuTreeVO[],
    ancestorPlatformOnly: boolean,
  ): boolean | undefined => {
    for (const item of items) {
      const currentPlatformOnly = ancestorPlatformOnly || item.platformOnly;
      if (item.id === trimmed) {
        return currentPlatformOnly;
      }
      if (item.children?.length) {
        const nested = walk(item.children, currentPlatformOnly);
        if (nested !== undefined) {
          return nested;
        }
      }
    }
    return undefined;
  };

  return walk(nodes, false) ?? false;
}

/**
 * 推导点击某节点行「新增」时的默认子节点类型。
 *
 * @param parent 父菜单节点（顶级新增传入 `undefined`）
 * @returns 推荐子节点类型（根 ➔ `M`、目录 ➔ `C`、菜单 ➔ `F`）
 */
export function getDefaultChildMenuType(parent?: MenuTreeVO | null): MenuType {
  if (!parent) {
    return 'M';
  }
  return parent.menuType === 'M' ? 'C' : 'F';
}

/**
 * 按 M / C / F 拓扑约束与双向图标兼容策略清洗菜单提交载荷：
 * 编辑存量菜单未更换图标时原样保留原始无前缀图标名，选新 `ep:*` 时转换为双端兼容 PascalCase，
 * `lucide:*` 或外链 URL 原样保存。
 *
 * @param draft 当前菜单表单草稿值
 * @param originalIcon 编辑前加载的后端存量图标字符串
 * @returns 对齐后端 `MenuSaveRequest` 契约的提交请求体
 */
export function sanitizeMenuSavePayload(
  draft: MenuFormDraft,
  originalIcon?: null | string,
): MenuSaveRequest {
  const base = {
    id: draft.mode === 'edit' ? draft.id : undefined,
    menuType: draft.menuType,
    parentId: draft.parentId.trim() || ROOT_MENU_ID,
    platformOnly: draft.platformOnly,
    sort: draft.sort || 0,
    status: draft.status,
    title: draft.title.trim(),
  };

  if (draft.menuType === 'F') {
    return {
      ...base,
      component: null,
      icon: null,
      isExternal: false,
      keepAlive: false,
      name: null,
      path: null,
      perms: draft.perms.trim(),
      redirect: null,
      visible: 0,
    };
  }

  const compatibleIcon = toCompatibleMenuIcon(draft.icon, originalIcon) || null;

  if (draft.menuType === 'M') {
    return {
      ...base,
      component: null,
      icon: compatibleIcon,
      isExternal: false,
      keepAlive: false,
      name: null,
      path: draft.path.trim(),
      perms: null,
      redirect: draft.redirect.trim() || null,
      visible: draft.visible,
    };
  }

  if (draft.isExternal) {
    return {
      ...base,
      component: null,
      icon: compatibleIcon,
      isExternal: true,
      keepAlive: false,
      name: null,
      path: draft.path.trim(),
      perms: draft.perms.trim() || null,
      redirect: null,
      visible: draft.visible,
    };
  }

  return {
    ...base,
    component: draft.component.trim(),
    icon: compatibleIcon,
    isExternal: false,
    keepAlive: draft.keepAlive,
    name: draft.name.trim(),
    path: draft.path.trim(),
    perms: draft.perms.trim() || null,
    redirect: null,
    visible: draft.visible,
  };
}
