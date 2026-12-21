export const PASSAGES = {
  english: [
    "The best way to learn a new skill is to practise a little every day, even when progress feels slow and the results are hard to see.",
    "A good interface gets out of the way. People notice it most when something goes wrong, so clear feedback matters more than decoration.",
    "Rain tapped against the window while the city slowly woke up, and somewhere down the street a tea stall began serving its first customers.",
  ],
  code: [
    "function debounce(fn, delay) {\n  let timer;\n  return (...args) => {\n    clearTimeout(timer);\n    timer = setTimeout(() => fn(...args), delay);\n  };\n}",
    "const groupBy = (items, key) =>\n  items.reduce((groups, item) => {\n    (groups[item[key]] ||= []).push(item);\n    return groups;\n  }, {});",
    "def binary_search(items, target):\n    low, high = 0, len(items) - 1\n    while low <= high:\n        mid = (low + high) // 2\n        if items[mid] == target:\n            return mid\n        if items[mid] < target:\n            low = mid + 1\n        else:\n            high = mid - 1\n    return -1",
  ],
};
