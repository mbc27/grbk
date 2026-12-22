(function () {
  'use strict';

  // 打印按钮：交给浏览器自带的打印 / 另存为 PDF
  var printButton = document.querySelector('[data-action="print"]');
  if (printButton) {
    printButton.addEventListener('click', function () {
      window.print();
    });
  }

  // ?print=1 时自动唤起打印面板（没有服务端 PDF 能力时的退路）
  if (document.body.getAttribute('data-autoprint') === '1') {
    window.addEventListener('load', function () {
      window.setTimeout(function () {
        window.print();
      }, 120);
    });
  }
})();