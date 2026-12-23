'use strict';

/**
 * 站点初始内容（首次启动或数据库为空时写入）。
 * 来源：个人信息.md 与旧版静态页面，后续可在 /admin 后台维护。
 */

let posts = [];
try {
  posts = require('./seed-posts.json');
} catch (_) {
  posts = [];
}

module.exports = {
  site: {
    name: '星成圣耀',
    title: '星成圣耀 · 技术博客',
    description:
      '星成圣耀的技术博客：记录服务器部署、网络排障、前后端开发与数据处理方面的实践笔记。',
    keywords: '星成圣耀,计算机运维,系统运维,网络管理,服务器部署,Linux,Windows Server,技术博客',
    domain: '',
    footerNote: '保持好奇，把每一次故障都当成一次学习。',
    icp: '',
  },

  profile: {
    name: '星成圣耀',
    englishName: 'X.C.S.Y.',
    role: '计算机运维工程师',
    tagline: '系统部署 · 网络架构 · 全栈实践',
    summary: [
      '我是星成圣耀，计算机科学与技术专业本科毕业，具备扎实的计算机基础知识，熟悉 Linux、Windows Server 与国产麒麟系统的部署与运维，能够独立完成企业级服务器交付、局域网建设与网络故障排查。',
      '在多批次服务器交付与多次企业网络故障处理中积累了实战经验；同时具备 Java、C#、Vue.js 的开发能力，习惯用运维视角看系统，用开发能力解决重复性问题。',
    ],
    location: '宁夏 · 银川市',
    email: '1211020825@flame.edu.kg',
    phone: '',
    wechatId: '',
    github: 'https://github.com/mbc27',
    avatarUrl: '',
    resumeUrl: '/resume.pdf',
    availability: '开放技术交流与合作机会',
  },

  hero: {
    greeting: '你好，我是',
    headline: '星成圣耀',
    subheadline: '计算机运维工程师',
    description:
      '把服务器交付做得可靠，把网络问题查到根因。这里有我的实践项目和技术笔记。',
    primaryCta: { label: '阅读博客', href: '/blog' },
    secondaryCta: { label: '联系我', href: '/contact' },
    stats: [
      { value: '运维实践', label: '服务器交付' },
      { value: '网络排障', label: '局域网建设' },
      { value: '前后端', label: '开发实践' },
      { value: '数据处理', label: 'Hadoop / Hive' },
    ],
  },

  skills: {
    cloud: [
      'Linux（CentOS）',
      'Windows Server',
      '国产麒麟系统',
      '网络规划与管理',
      '服务器部署与加固',
      'MySQL 数据库',
      'Java / C#',
      'Vue.js',
      'Hadoop / Hive',
      '运维可视化',
    ],
    groups: [
      {
        title: '操作系统',
        items: ['Linux（CentOS）', 'Windows Server', '国产麒麟系统', 'VMware 虚拟化'],
      },
      {
        title: '网络技术',
        items: ['局域网搭建与维护', '路由器与交换机配置', '监控设备安装运维', '网络故障排查'],
      },
      {
        title: '开发能力',
        items: ['Java 企业应用开发', 'C# 后端开发', 'Vue.js 前端开发', 'HTML5 / CSS3 / Bootstrap'],
      },
      {
        title: '数据与大数据',
        items: ['MySQL 数据库设计与优化', 'Hadoop 编程', 'Hive 数据处理', 'Excel 透视表分析'],
      },
      {
        title: '运维与内容',
        items: ['服务器安全加固', '日志分析与告警巡检', '运维报告可视化', 'PR / 剪映 / PS'],
      },
    ],
  },

  experiences: [
    {
      period: '2024.10 — 2025.02',
      role: '视频剪辑',
      company: '某文化传媒公司',
      type: '全职',
      highlights: [
        '使用 PR 与剪映独立完成多条农产品宣传视频，配合封面设计优化视觉呈现。',
        '引入模板化剪辑流程，缩短单条视频制作时间，支撑团队月度产出量提升。',
      ],
    },
    {
      period: '2023.03 — 2023.08',
      role: '计算机运维（实习）',
      company: '某智能科技公司',
      type: '实习',
      highlights: [
        '处理数十次客户公司内部局域网及无线网络故障，优化配置，保障办公网络高峰期可用性。',
        '独立完成一批 Windows Server 与 Linux（CentOS）系统的安装、初始化配置及安全加固，协助搭建内网文件共享与打印服务，消除单点故障风险。',
        '利用 Excel 透视表与图表分析网络流量日志和设备告警记录，输出可视化运维报告，帮助缩短平均故障恢复时间。',
      ],
    },
    {
      period: '2022.07 — 2023.02',
      role: '系统运维工程师',
      company: '某科贸公司',
      type: '全职',
      highlights: [
        '独立完成一批操作系统与服务器的安装与配置，涵盖 Linux、Windows 及国产麒麟系统。',
        '参与搭建覆盖多个办公区域的局域网，配置调试多台路由器与交换机，保障企业网络与监控设备稳定运行。',
        '负责客户核心业务软件与办公应用的维护，通过定期巡检降低软件故障率。',
      ],
    },
  ],

  practice: [
    {
      period: '2023.12 — 2024.03',
      role: '寒假社会实践 · 前端开发',
      company: '某自动化公司',
      highlights: [
        '参与员工管理系统开发，设计并实现用户认证与权限管理模块，采用加密存储与 Session 机制保障系统安全上线。',
        '使用 Vue.js 开发多个可复用业务组件，提升前端模块复用率，降低后续维护成本。',
        '通过响应式设计与性能优化，提升系统在移动端与桌面端的加载速度。',
      ],
    },
  ],

  education: [
    {
      degree: '本科 · 计算机科学与技术',
      school: '某本科院校',
      period: '2023.09 — 2025.06',
      highlights: [
        '主修课程：嵌入式系统原理与设计、信号与系统、C# 计算机程序设计。',
      ],
    },
    {
      degree: '大专 · 软件技术',
      school: '某专科院校',
      period: '2020.09 — 2023.06',
      highlights: [
        '主修课程：Java 企业应用开发、MySQL 数据库、Hadoop 编程。',
        '独立完成多个前后端课程项目开发。',
      ],
    },
  ],

  projects: [
    {
      title: '协同管理智云平台',
      category: 'dev',
      summary:
        '使用 C# 开发后端逻辑，优化数据库查询与界面交互，完成多个 API 接口开发，提升系统整体稳定性。',
      tags: ['C#', 'API 开发', '数据库优化'],
      cover: '/images/projects/collab-platform.jpg',
      demoUrl: '',
      codeUrl: '',
      featured: true,
    },
    {
      title: '企业信息管理系统',
      category: 'dev',
      summary:
        '主导技术选型，基于 MyBatis、Java、HTML5、CSS3 与 Bootstrap 完成系统开发，负责数据库设计与性能优化。',
      tags: ['Java', 'MyBatis', 'Bootstrap'],
      cover: '/images/projects/enterprise-info.jpg',
      demoUrl: '',
      codeUrl: '',
      featured: true,
    },
    {
      title: '员工管理系统',
      category: 'dev',
      summary:
        '设计并实现用户认证与权限管理模块，使用 Vue.js 开发多个可复用组件，提升前端模块复用率。',
      tags: ['Vue.js', '用户认证', '权限管理'],
      cover: '/images/projects/employee-system.jpg',
      demoUrl: '',
      codeUrl: '',
      featured: true,
    },
    {
      title: '企业服务器部署与加固',
      category: 'ops',
      summary:
        '独立完成一批服务器与操作系统交付，覆盖 Linux、Windows 及国产麒麟系统，配套完成安全加固与部署文档。',
      tags: ['Linux', 'Windows Server', '安全加固'],
      cover: '/images/projects/server-deploy.jpg',
      demoUrl: '',
      codeUrl: '',
      featured: false,
    },
    {
      title: '企业局域网建设',
      category: 'ops',
      summary:
        '参与搭建覆盖多个办公区域的局域网，配置调试多台路由器与交换机，保障企业网络高峰期稳定可用。',
      tags: ['网络设备', '路由器', '交换机'],
      cover: '/images/projects/lan-network.jpg',
      demoUrl: '',
      codeUrl: '',
      featured: false,
    },
    {
      title: '大数据处理与分析',
      category: 'data',
      summary:
        '使用 Hadoop 与 Hive 完成多个数据处理分析任务，处理一批模拟数据，沉淀可复用的数据处理流程。',
      tags: ['Hadoop', 'Hive', '数据处理'],
      cover: '/images/projects/big-data.jpg',
      demoUrl: '',
      codeUrl: '',
      featured: false,
    },
  ],

  posts,

  contact: {
    intro:
      '如果你有运维、系统部署或前后端开发相关的交流与合作机会，欢迎通过邮箱或留言联系我。',
    email: '1211020825@flame.edu.kg',
    phone: '',
    location: '宁夏 · 银川市',
    github: 'https://github.com/mbc27',
    wechatOfficial: 'https://mp.weixin.qq.com/mp/profile_ext?action=home&__biz=Mzg2NjczMTYxNA==&scene=124#wechat_redirect',
    wechatQr: '/images/wechat-qrcode.png',
    note: '留言会先经过审核再展示，请勿提交广告或敏感信息。',
  },

  weather: {
    city: '银川市',
    timezone: 'Asia/Shanghai',
  },
};