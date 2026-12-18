import test from 'node:test';
import assert from 'node:assert/strict';
import { addressBook } from '../../../assets/xiaoman/nest/workstation/navigation.mjs';
import { projection } from '../../../assets/xiaoman/nest/workstation/motion.mjs';

const home = new URL('https://localhost:1313/site/');
const book = addressBook(home,{blogs:{path:'/site/blogs/',items:{first:{path:'/site/blogs/paper/'}}}});

test('Only published pages open in the projector, including project-site aliases',()=>{
  assert.equal(book.input('zhgyqc.site').local.href,home.href);
  assert.equal(book.input('zhgyqc.site/blogs').local.pathname,'/site/blogs/');
  assert.equal(book.input('/blogs/page/2/').local.pathname,'/site/blogs/page/2/');
  assert.equal(book.input('/blogs/paper/#results').local.hash,'#results');
  assert.equal(book.input('https://localhost:1313/site/blogs/').label,'zhgyqc.site/blogs/');
  assert.equal(book.input('zhgyqc.site/nest/').external,'https://zhgyqc.site/nest/');
  assert.equal(book.input('zhgyqc.site.evil.example').external,'https://zhgyqc.site.evil.example/');
  assert.equal(book.input('Google 相机').external,'https://www.google.com/search?q=Google%20%E7%9B%B8%E6%9C%BA');
  for (const value of ['',' javascript:alert(0)','data:text/html,test','https://user@example.org','https://']) {
    assert.equal(book.input(value),null);
  }
});

test('Screen motion is reversible and Xiaoman only changes sides under the rail',()=>{
  let previous = projection(0);
  assert.equal(previous.power,0);
  assert.equal(previous.left,1);
  for (let i=1;i<=1000;i++) {
    const pose = projection(i/1000);
    for (const key of ['shift','power','beam','spread','rise','opacity','content']) {
      assert.ok(pose[key] >= previous[key] && pose[key]-previous[key] < .01);
    }
    if (pose.side !== previous.side) {
      for (const p of [previous,pose]) assert.deepEqual([p.duck,p.left,p.right],[1,0,0]);
    }
    previous = pose;
  }
  assert.deepEqual([previous.duck,previous.left,previous.right,previous.rise,previous.opacity],[0,1,1,1,1]);
});
