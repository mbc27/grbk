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
    title: '星成圣耀 · 计算机运维工程师',
    description:
      '星成圣耀的个人网站：计算机运维工程师，专注服务器部署、网络架构与全栈开发，提供简历、项目作品与技术文章。',
    keywords: '星成圣耀,计算机运维,系统运维,网络管理,服务器部署,Linux,Windows Server,简历',
    domain: '',
    footerNote: '保持好奇，把每一次故障都当成一次学习。',
    icp: '',
  },

  profile: {
    name: '星成圣耀',
    englishName: 'Xingcheng Shengyao',
    role: '计算机运维工程师',
    tagline: '系统部署 · 网络架构 · 全栈实践',
    summary: [
      '我是星成圣耀，计算机科学与技术专业本科毕业，具备扎实的计算机基础知识，熟悉 Linux、Windows Server 与国产麒麟系统的部署与运维，能够独立完成企业级服务器交付、局域网建设与网络故障排查。',
      '在 50+ 台服务器交付、30+ 次企业网络故障处理中积累了实战经验；同时具备 Java、C#、Vue.js 的开发能力，习惯用运维视角看系统，用开发能力解决重复性问题。',
    ],
    location: '宁夏 · 银川市',
    email: 'xingcheng@example.com',
    phone: '13800138000',
    wechatId: '13800138000',
    github: 'https://github.com/mbc27',
    avatarUrl: '',
    resumeUrl: '/files/resume-xingcheng.pdf',
    availability: '目前开放计算机运维 / 系统运维岗位机会',
  },

  hero: {
    greeting: '你好，我是',
    headline: '星成圣耀',
    subheadline: '计算机运维工程师',
    description:
      '把服务器交付做得可靠，把网络问题查到根因。这里有我的简历、项目作品和技术笔记。',
    primaryCta: { label: '查看作品', href: '/portfolio' },
    secondaryCta: { label: '联系我', href: '/contact' },
    stats: [
      { value: '50+', label: '服务器部署交付' },
      { value: '30+', label: '企业网络故障处理' },
      { value: '99.5%', label: '高峰期网络可用性' },
      { value: '5 年', label: '学习与实践积累' },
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
      company: '宁夏星野文化传媒有限公司',
      type: '全职',
      highlights: [
        '使用 PR 与剪映独立完成 20+ 条农产品宣传视频，平均点击量提升 15%，有效推广杏干、红枣等产品。',
        '通过 PS 设计农产品电商平台封面图，优化视觉呈现，助力店铺转化率提高 10%。',
        '引入模板化剪辑流程，将单条视频平均制作时间缩短 30%，支撑团队月度产出量增加 25%。',
      ],
    },
    {
      period: '2023.03 — 2023.08',
      role: '计算机运维（实习）',
      company: '宁夏启元智能科技有限公司',
      type: '实习',
      highlights: [
        '处理超过 30 次客户公司内部局域网及无线网络故障，通过优化配置，确保办公网络高峰期可用性在 99.5% 以上。',
        '沟通新客户需求，完成监控设备的安装、调试与后续运维工作。',
        '独立完成 15 台 Windows Server 与 Linux（CentOS）系统的安装、初始化配置及安全加固，协助搭建 3 套内网文件共享与打印服务集群，消除单点故障风险。',
        '利用 Excel 透视表与 PPT 图表分析网络流量日志和设备告警记录，输出可视化运维报告，帮助客户平均故障恢复时间缩短 30%。',
      ],
    },
    {
      period: '2022.07 — 2023.02',
      role: '系统运维工程师',
      company: '宁夏智联科贸有限公司',
      type: '全职',
      highlights: [
        '独立完成 50+ 台操作系统与服务器的安装与配置，涵盖 Linux、Windows 及国产麒麟系统，交付成功率 100%。',
        '参与搭建覆盖 3 个办公区域的局域网，配置调试 10 余台路由器与交换机，保障企业网络与监控设备稳定运行。',
        '负责客户核心业务软件与办公应用的维护，通过客户反馈与定期巡检，将软件故障率降低 30%。',
      ],
    },
  ],

  practice: [
    {
      period: '2023.12 — 2024.03',
      role: '寒假社会实践 · 前端开发',
      company: '银川恒信自动化有限公司',
      highlights: [
        '参与员工管理系统开发，设计并实现用户认证与权限管理模块，采用加密存储与 Session 机制保障系统安全上线。',
        '使用 Vue.js 开发 10+ 可复用业务组件，前端模块复用率提升约 20%，降低后续维护成本。',
        '通过响应式设计与性能优化，系统在移动端与桌面端加载速度提升约 25%。',
      ],
    },
  ],

  education: [
    {
      degree: '本科 · 计算机科学与技术',
      school: '宁夏信息工程学院',
      period: '2023.09 — 2025.06',
      highlights: [
        '绩点 3.2/4.0，专业排名前 10%。',
        '2023—2024 学年校级二等奖学金。',
        '主修课程：嵌入式系统原理与设计、信号与系统、C# 计算机程序设计。',
      ],
    },
    {
      degree: '大专 · 软件技术',
      school: '宁夏工业职业学院',
      period: '2020.09 — 2023.06',
      highlights: [
        '专业排名前 10%，获校级一等奖学金。',
        '主修课程：Java 企业应用开发、MySQL 数据库、Hadoop 编程。',
        '独立完成 3 个前后端项目开发，其中 1 个部署至阿里云服务器。',
      ],
    },
  ],

  projects: [
    {
      title: '协同管理智云平台',
      category: 'dev',
      summary:
        '使用 C# 开发后端逻辑，优化数据库查询与界面交互，完成 10+ 个 API 接口开发，提升系统整体稳定性。',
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
        '设计并实现用户认证与权限管理模块，使用 Vue.js 开发 10+ 个可复用组件，前端模块复用率提升约 20%。',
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
        '独立完成 50+ 台服务器与操作系统交付，覆盖 Linux、Windows 及国产麒麟系统，配套完成安全加固与部署文档。',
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
        '参与搭建覆盖 3 个办公区域的局域网，配置调试 10 余台路由器与交换机，保障高峰期网络可用性 99.5% 以上。',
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
        '使用 Hadoop 与 Hive 完成多个数据处理分析任务，处理模拟数据量超 5 万条，沉淀可复用的数据处理流程。',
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
      '如果你有运维、系统部署或前后端开发相关的合作与岗位机会，欢迎随时联系我。邮件通常会在 24 小时内回复。',
    email: 'xingcheng@example.com',
    phone: '13800138000',
    location: '宁夏 · 银川市',
    github: 'https://github.com/mbc27',
    wechatQr: '/images/wechat-qrcode.png',
    note: '留言会先经过审核再展示，请勿提交广告或敏感信息。',
  },

  weather: {
    city: '银川市',
    latitude: 38.984,
    longitude: 106.384,
    timezone: 'Asia/Shanghai',
  },
};