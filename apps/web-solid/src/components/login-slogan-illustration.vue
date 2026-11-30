<script setup lang="ts">
/**
 * 登录页左侧品牌主视觉矢量插画（三阶精密基座 + 认证盾牌 + 多租户隔离节点，离线零外网依赖且自适应明暗主题）。
 *
 * @author Ateng
 * @since 2026-11-30
 */
defineOptions({ name: 'LoginSloganIllustration' });
</script>

<template>
  <svg
    aria-hidden="true"
    class="text-primary select-none"
    data-testid="login-slogan-illustration"
    fill="none"
    viewBox="0 0 420 340"
    xmlns="http://www.w3.org/2000/svg"
  >
    <defs>
      <radialGradient id="solid-slogan-halo" cx="50%" cy="54%" r="48%">
        <stop offset="0%" stop-color="#3b82f6" stop-opacity="0.24" />
        <stop offset="65%" stop-color="#1d4ed8" stop-opacity="0.08" />
        <stop offset="100%" stop-color="#1d4ed8" stop-opacity="0" />
      </radialGradient>
      <linearGradient
        id="solid-tier-base"
        x1="90"
        x2="330"
        y1="210"
        y2="290"
        gradientUnits="userSpaceOnUse"
      >
        <stop offset="0%" stop-color="#1e293b" />
        <stop offset="100%" stop-color="#0f172a" />
      </linearGradient>
      <linearGradient
        id="solid-tier-mid"
        x1="110"
        x2="310"
        y1="158"
        y2="230"
        gradientUnits="userSpaceOnUse"
      >
        <stop offset="0%" stop-color="#2563eb" stop-opacity="0.88" />
        <stop offset="100%" stop-color="#1e40af" stop-opacity="0.92" />
      </linearGradient>
      <linearGradient
        id="solid-tier-top"
        x1="130"
        x2="290"
        y1="112"
        y2="176"
        gradientUnits="userSpaceOnUse"
      >
        <stop offset="0%" stop-color="#60a5fa" />
        <stop offset="52%" stop-color="#2563eb" />
        <stop offset="100%" stop-color="#1d4ed8" />
      </linearGradient>
      <linearGradient
        id="solid-shield-grad"
        x1="184"
        x2="236"
        y1="54"
        y2="122"
        gradientUnits="userSpaceOnUse"
      >
        <stop offset="0%" stop-color="#ffffff" />
        <stop offset="100%" stop-color="#dbeafe" />
      </linearGradient>
    </defs>

    <!-- 背景径向光晕与精密制图参考网格 -->
    <circle cx="210" cy="184" fill="url(#solid-slogan-halo)" r="154" />
    <g opacity="0.24" stroke="currentColor" stroke-width="0.8">
      <line x1="48" x2="372" y1="292" y2="292" />
      <line stroke-dasharray="4 4" x1="56" x2="210" y1="208" y2="300" />
      <line stroke-dasharray="4 4" x1="364" x2="210" y1="208" y2="300" />
    </g>

    <!-- 底层基座：通用底座与双装配内核 -->
    <g>
      <path
        d="M210 206L334 252L210 298L86 252L210 206Z"
        fill="url(#solid-tier-base)"
        stroke="#475569"
        stroke-opacity="0.45"
        stroke-width="1"
      />
      <path d="M86 252L210 298V312L86 266V252Z" fill="#0f172a" />
      <path d="M334 252L210 298V312L334 266V252Z" fill="#1e293b" />
      <path
        d="M126 254L210 285L294 254"
        stroke="#60a5fa"
        stroke-opacity="0.35"
        stroke-width="1.2"
      />
    </g>

    <!-- 中层基座：SaaS 多租户物理/逻辑隔离面 -->
    <g>
      <path
        d="M210 156L314 195L210 234L106 195L210 156Z"
        fill="url(#solid-tier-mid)"
        stroke="#93c5fd"
        stroke-opacity="0.65"
        stroke-width="1.1"
      />
      <path
        d="M106 195L210 234V246L106 207V195Z"
        fill="#1e3a8a"
        fill-opacity="0.92"
      />
      <path
        d="M314 195L210 234V246L314 207V195Z"
        fill="#1d4ed8"
        fill-opacity="0.88"
      />
      <!-- 多租户节点锚点 -->
      <circle cx="152" cy="195" fill="#bfdbfe" r="3.5" />
      <circle cx="210" cy="214" fill="#ffffff" r="4" />
      <circle cx="268" cy="195" fill="#bfdbfe" r="3.5" />
    </g>

    <!-- 顶层核心平台：管理控制台与强权限内核 -->
    <g>
      <path
        d="M210 112L292 143L210 174L128 143L210 112Z"
        fill="url(#solid-tier-top)"
        stroke="#eff6ff"
        stroke-opacity="0.85"
        stroke-width="1.2"
      />
      <path d="M128 143L210 174V184L128 153V143Z" fill="#1d4ed8" />
      <path d="M292 143L210 174V184L292 153V143Z" fill="#2563eb" />
      <!-- 顶部中心发光锚盘 -->
      <ellipse
        cx="210"
        cy="142"
        fill="#ffffff"
        fill-opacity="0.22"
        rx="34"
        ry="13"
      />
    </g>

    <!-- 中央安全盾牌徽章（统一认证与 RBAC 守卫） -->
    <g>
      <path
        d="M210 50L242 62V86C242 106 227 121 210 128C193 121 178 106 178 86V62L210 50Z"
        fill="url(#solid-shield-grad)"
        stroke="#2563eb"
        stroke-width="2"
      />
      <path
        d="M210 58L234 67V86C234 101 223 113 210 119C197 113 186 101 186 86V67L210 58Z"
        fill="#1d4ed8"
        fill-opacity="0.1"
      />
      <!-- 盾内三阶微缩标识 -->
      <path d="M202 76H222L219 81H199L202 76Z" fill="#1d4ed8" />
      <path
        d="M199 85H225L222 90H196L199 85Z"
        fill="#1d4ed8"
        fill-opacity="0.82"
      />
      <path
        d="M196 94H228L225 99H193L196 94Z"
        fill="#1d4ed8"
        fill-opacity="0.64"
      />
    </g>

    <!-- 左上浮卡：组织与权限矩阵 -->
    <g>
      <path
        d="M116 122L166 96"
        stroke="#3b82f6"
        stroke-dasharray="3 3"
        stroke-opacity="0.55"
        stroke-width="1.2"
      />
      <rect
        class="fill-white/90 dark:fill-slate-900/90"
        height="54"
        rx="10"
        stroke="#93c5fd"
        stroke-opacity="0.65"
        stroke-width="1"
        width="90"
        x="38"
        y="76"
      />
      <circle cx="56" cy="94" fill="#2563eb" fill-opacity="0.16" r="8" />
      <circle cx="56" cy="94" fill="#2563eb" r="3.5" />
      <rect
        fill="#2563eb"
        fill-opacity="0.72"
        height="5"
        rx="2.5"
        width="44"
        x="70"
        y="91.5"
      />
      <rect
        fill="#94a3b8"
        fill-opacity="0.45"
        height="4"
        rx="2"
        width="62"
        x="48"
        y="109"
      />
      <rect
        fill="#60a5fa"
        fill-opacity="0.65"
        height="4"
        rx="2"
        width="46"
        x="48"
        y="117"
      />
    </g>

    <!-- 右上浮卡：实时审计与监控脉冲 -->
    <g>
      <path
        d="M304 122L254 96"
        stroke="#3b82f6"
        stroke-dasharray="3 3"
        stroke-opacity="0.55"
        stroke-width="1.2"
      />
      <rect
        class="fill-white/90 dark:fill-slate-900/90"
        height="58"
        rx="10"
        stroke="#93c5fd"
        stroke-opacity="0.65"
        stroke-width="1"
        width="92"
        x="292"
        y="74"
      />
      <rect
        fill="#2563eb"
        fill-opacity="0.22"
        height="14"
        rx="3"
        width="9"
        x="306"
        y="108"
      />
      <rect
        fill="#2563eb"
        fill-opacity="0.55"
        height="22"
        rx="3"
        width="9"
        x="320"
        y="100"
      />
      <rect fill="#2563eb" height="30" rx="3" width="9" x="334" y="92" />
      <rect fill="#38bdf8" height="25" rx="3" width="9" x="348" y="97" />
      <rect
        fill="#60a5fa"
        fill-opacity="0.85"
        height="18"
        rx="3"
        width="9"
        x="362"
        y="104"
      />
      <rect
        fill="#94a3b8"
        fill-opacity="0.5"
        height="4"
        rx="2"
        width="48"
        x="306"
        y="83"
      />
    </g>

    <!-- 装饰性精微漂浮点 -->
    <circle cx="90" cy="166" fill="#60a5fa" fill-opacity="0.65" r="3" />
    <circle cx="336" cy="170" fill="#2563eb" fill-opacity="0.55" r="3.5" />
    <circle cx="210" cy="30" fill="#3b82f6" fill-opacity="0.5" r="2.5" />
  </svg>
</template>
