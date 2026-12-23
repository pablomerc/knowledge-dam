# ML research

## The loss before any training
puzzle, comfortable

A classifier has 1,000 balanced classes and freshly initialised weights, so it spreads its probability almost evenly.

1. Roughly what cross-entropy loss (in nats) do you expect at step 0?
2. Your log shows 25 instead. What does that suggest?

### Answer
Each class gets about 1/1000, so the loss is -log(1/1000) = log(1000), about 6.9. A value of 25 means the model starts out confidently wrong: the initial logits are far too large (bad initialisation or scaling), or the labels or loss are wired up wrongly. It is a cheap check to do before every training run.

### Proof
```python
import math
assert abs(math.log(1000) - 6.9) < 0.01
```

## A good test for a rare disease
puzzle, comfortable

1% of patients have a disease. Your model catches 90% of the sick patients and correctly clears 95% of the healthy ones.

A patient is flagged by the model. What is the chance that they are really sick: about 90%, 50% or 15%? Show the numbers.

### Answer
About 15%. Out of 10,000 patients, 100 are sick and 90 of them are flagged. Of the 9,900 healthy ones, 5% are flagged, which is 495. So 90 / (90 + 495) = 0.154. With rare classes the false positives swamp the true ones, which is why precision or a precision-recall curve matters more here than accuracy.

### Proof
```python
assert abs(90 / (90 + 495) - 0.154) < 0.001
```

## What a small loss drop is worth
puzzle, comfortable

Your language model's loss falls from 2.0 to 1.9 nats per token.

1. How do you get perplexity from this loss?
2. By roughly what percentage does perplexity fall?

### Answer
Perplexity is exp(loss). The ratio is exp(1.9) / exp(2.0) = exp(-0.1), about 0.905, so perplexity falls by roughly 9.5%. The size of the relative drop depends only on the difference in loss, not on where it started. This assumes the loss is in nats: with bits it would be 2 to the power of the loss.

### Proof
```python
import math
assert abs(1 - math.exp(-0.1) - 0.095) < 0.001
```

## Do more heads mean more weights?
puzzle, comfortable

A standard multi-head attention layer has model size 512, 8 heads, and no bias terms.

1. How many weights does it have?
2. What happens to that number with 16 heads?

### Answer
There are four matrices (query, key, value and output), each 512 x 512, so 4 * 512 * 512 = 1,048,576 weights. With 16 heads the number stays the same: each head gets size 512 / 16 = 32 instead of 64, so the same matrices are just split into more pieces.

### Proof
```python
assert 4 * 512 * 512 == 1_048_576
assert 3 * 16 * (512 * (512 // 16)) + 512 * 512 == 3 * 8 * (512 * (512 // 8)) + 512 * 512
```

## How small is a LoRA?
puzzle, starting out

A weight matrix has shape 4096 x 4096. You fine-tune it with LoRA at rank 8, keeping the original matrix frozen.

1. How many weights do you train?
2. Roughly what share of the full matrix is that?

### Answer
LoRA trains two matrices, 4096 x 8 and 8 x 4096, so 2 * 4096 * 8 = 65,536 weights. The full matrix has 16,777,216, so that is about 0.4%. The update can only have rank 8, which is the price for training so few weights.

### Proof
```python
assert 2 * 4096 * 8 == 65_536
assert abs(65_536 / 4096**2 - 0.0039) < 0.0001
```

## Three small filters or one large one?
puzzle, starting out

You stack three 3x3 convolutions with stride 1.

1. How large a patch of the input does one output pixel see?
2. Compared with a single convolution that sees the same patch, does the stack use more or fewer weights (same number of channels C in and out, no biases)?

### Answer
Each layer adds 2 pixels, so 3, then 5, then 7: a 7x7 patch. The stack has 3 * 9 = 27 times C squared weights, and one 7x7 layer has 49 times C squared, so the stack is smaller. It also has two extra nonlinearities in between.

### Proof
```python
size = 1
for kernel in (3, 3, 3):
    size += kernel - 1
assert size == 7 and 3 * 3 * 3 < 7 * 7
```

## Why attention is scaled
concept, comfortable

Attention divides the query-key scores by the square root of the key size before the softmax.

What would go wrong without that division when the keys are large, for example of size 512? Explain it in terms of the size of the scores and what the softmax does to the gradients.

### Answer
A dot product of two vectors with independent entries of mean 0 and variance 1 has variance equal to their size d, so scores grow like the square root of d (about 23 for 512). Large scores make the softmax almost one-hot, and there its gradient is close to zero, so learning stalls. Dividing by the square root of d brings the variance back to about 1.

## The leak in the preprocessing
concept, comfortable

A colleague standardises a dataset (subtracts the mean, divides by the standard deviation), then splits it into train and test sets, then reports the test score.

What is wrong with the order, why does it matter, and in which situation would the damage be large rather than tiny?

### Answer
The mean and standard deviation were computed with the test data, so information about the test set leaked into training. The statistics should come from the training set only and then be applied to both. With many independent samples the effect is tiny. It becomes large with few samples, with outliers in the test set, when the test set comes from a different site or time, or when the preprocessing uses labels, such as feature selection on the whole dataset.

## Is 0.3 points a real gain?
concept, comfortable

Your method scores 82.1% and the baseline 81.8%. Each was trained once, with one random seed. When you later rerun the baseline with five seeds, its scores have a standard deviation of 0.5 points.

What can you conclude, and what would you run or report next?

### Answer
You cannot conclude that the method is better: a gap of 0.3 is smaller than the ordinary spread between seeds. Run both methods with several seeds (the same seeds or the same splits if possible), report the mean with a spread or a confidence interval, and compare paired differences. Give both methods the same tuning budget. If the test set is small, also account for its sampling error, for example with a bootstrap over test examples.

## Which way round is the KL?
concept, advanced

You fit a simple distribution q with one peak to a target p with two far-apart peaks.

What does q look like if you minimise KL(p || q), and what if you minimise KL(q || p)? Say why, and name one place in ML where each is used.

### Answer
KL(p || q) averages over p and punishes q for having little mass where p has some, so q spreads out to cover both peaks (mass covering). Maximum likelihood training minimises this one. KL(q || p) averages over q and punishes q for putting mass where p has little, so q locks on to one peak (mode seeking). Variational inference, such as the ELBO in a VAE, uses this one.

## What a residual connection buys you
concept, starting out

A very deep plain network trains worse than a shallow one, even on the training set. Adding residual connections (output = x + f(x)) fixes much of this.

Explain why, thinking about both the gradient and what a layer has to learn in order to do nothing.

### Answer
The derivative of x + f(x) is 1 plus the derivative of f, so there is always a direct path for the gradient, instead of a product of many factors that can shrink or blow up. A layer can also become the identity by making f close to zero, which is easy, while a plain layer has to learn the identity from scratch. Because the training error is worse too, the problem in plain deep networks is optimisation and not overfitting.

## Adam and weight decay
concept, advanced

With plain SGD, adding an L2 penalty to the loss is equivalent to weight decay. With Adam it is not.

Why does the L2 penalty behave differently inside Adam, and what does AdamW change?

### Answer
Adam divides each gradient by a running estimate of its size. If the penalty is part of the gradient, it is divided too, so weights with large gradients are decayed less than weights with small ones. AdamW keeps the penalty out of the gradient and subtracts a fraction (learning rate times decay) of the weight directly, so all weights shrink at the same relative rate and the decay is independent of the gradient history.

## Why start with a small learning rate?
concept, comfortable

Transformers are often trained with warmup: the learning rate climbs from near zero over the first few hundred or thousand steps.

Give two reasons why the first steps are riskier than later ones, and what you would see in the loss curve without warmup.

### Answer
Early on, the gradients are large and point in quickly changing directions because the weights are random, so big steps can push the network into a bad region. Adam's running estimate of the gradient size is also based on only a few steps, so its step sizes are unreliable. Without warmup you may see the loss spike, turn into NaN, or settle on a plateau well above where it should be.

## Softmax that does not overflow
function, starting out

Write `softmax(scores, temperature=1.0)`. It takes a list of numbers and returns a list of probabilities.

It must also work for large scores such as 1000, where `math.exp` overflows.

### Starter
```python
import math

def softmax(scores, temperature=1.0):
    # your code here
```

### Checks
```python
assert softmax([1000.0, 1000.0]) == [0.5, 0.5]
assert abs(softmax([0.0, math.log(3)])[1] - 0.75) < 1e-6
assert abs(sum(softmax([1.0, 2.0, 3.0])) - 1.0) < 1e-6
assert softmax([1.0, 2.0], temperature=0.1)[1] > softmax([1.0, 2.0])[1]
```

### Solution
```python
import math

def softmax(scores, temperature=1.0):
    scaled = [s / temperature for s in scores]
    top = max(scaled)
    exps = [math.exp(s - top) for s in scaled]
    total = sum(exps)
    return [e / total for e in exps]
```

### Answer
Subtracting the largest score changes nothing in the result, because the factor cancels, but it keeps every exponent at or below 0. A lower temperature makes the distribution sharper.

## Cross-entropy straight from the scores
function, comfortable

Write `cross_entropy(logits, target)`: the loss for one example, given a list of raw scores and the index of the right class.

Don't compute the softmax first and then its log: for `[1000.0, 0.0]` and target 1 that would give log(0).

### Starter
```python
import math

def cross_entropy(logits, target):
    # your code here
```

### Checks
```python
assert abs(cross_entropy([0.0, 0.0], 0) - math.log(2)) < 1e-6
assert abs(cross_entropy([1000.0, 0.0], 1) - 1000.0) < 1e-6
assert abs(cross_entropy([1000.0, 0.0], 0) - 0.0) < 1e-6
assert abs(cross_entropy([1.0, 2.0, 3.0], 2) - 0.4076059644443806) < 1e-6
```

### Solution
```python
import math

def cross_entropy(logits, target):
    top = max(logits)
    log_total = top + math.log(sum(math.exp(x - top) for x in logits))
    return log_total - logits[target]
```

### Answer
The loss is log(sum(exp(logits))) - logits[target]. Taking the largest score out of the sum (the log-sum-exp trick) keeps it finite.

## Nucleus sampling, step one
function, comfortable

In top-p (nucleus) sampling you only sample from the smallest set of tokens whose probabilities add up to at least p.

Write `nucleus(probs, p)`. It returns the indices of the kept tokens, most likely first. The token that reaches p is kept.

### Starter
```python
def nucleus(probs, p):
    # your code here
```

### Checks
```python
assert nucleus([0.5, 0.25, 0.125, 0.125], 0.75) == [0, 1]
assert nucleus([0.125, 0.5, 0.375], 0.6) == [1, 2]
assert nucleus([0.25, 0.75], 0.1) == [1]
assert nucleus([0.25, 0.75], 1.0) == [1, 0]
```

### Solution
```python
def nucleus(probs, p):
    order = sorted(range(len(probs)), key=lambda i: -probs[i])
    kept, total = [], 0.0
    for i in order:
        kept.append(i)
        total += probs[i]
        if total >= p:
            break
    return kept
```

### Answer
Sort by probability, then add tokens until the total reaches p. At least one token is always kept. The number of kept tokens adapts: few when the model is sure, many when it is not.

## AUROC as a contest
function, comfortable

AUROC is the chance that a random positive example gets a higher score than a random negative one. Ties count as half.

Write `auroc(labels, scores)` from that definition. Labels are 0 or 1. A slow version that compares all pairs is fine.

### Starter
```python
def auroc(labels, scores):
    # your code here
```

### Checks
```python
assert auroc([0, 0, 1, 1], [0.1, 0.2, 0.8, 0.9]) == 1.0
assert auroc([1, 1, 0, 0], [0.1, 0.2, 0.8, 0.9]) == 0.0
assert auroc([0, 1, 0, 1], [0.5, 0.5, 0.5, 0.5]) == 0.5
assert auroc([0, 0, 1, 1], [0.1, 0.4, 0.35, 0.8]) == 0.75
```

### Solution
```python
def auroc(labels, scores):
    pos = [s for y, s in zip(labels, scores) if y == 1]
    neg = [s for y, s in zip(labels, scores) if y == 0]
    wins = sum((p > n) + 0.5 * (p == n) for p in pos for n in neg)
    return wins / (len(pos) * len(neg))
```

### Answer
Only the order of the scores matters, so AUROC says nothing about calibration or about which threshold to use. A faster version sorts once and uses ranks.

## Is the model as sure as it should be?
function, advanced

Expected calibration error (ECE) compares confidence with accuracy.

Write `ece(confidences, correct, bins=10)`:

- put each prediction in one of `bins` equal-width bins by its confidence (1.0 goes in the last bin)
- in each bin, take the gap between the average confidence and the accuracy
- return the average gap, weighted by how many predictions are in each bin

### Starter
```python
def ece(confidences, correct, bins=10):
    # your code here
```

### Checks
```python
assert abs(ece([1.0, 1.0], [1, 1]) - 0.0) < 1e-6
assert abs(ece([0.95, 0.95], [1, 0]) - 0.45) < 1e-6
assert abs(ece([0.95, 0.55], [1, 0]) - 0.3) < 1e-6
assert abs(ece([0.75, 0.75, 0.75, 0.75], [1, 1, 1, 0]) - 0.0) < 1e-6
```

### Solution
```python
def ece(confidences, correct, bins=10):
    groups = [[] for _ in range(bins)]
    for conf, ok in zip(confidences, correct):
        groups[min(int(conf * bins), bins - 1)].append((conf, ok))
    total = 0.0
    for group in groups:
        if group:
            mean_conf = sum(c for c, _ in group) / len(group)
            accuracy = sum(ok for _, ok in group) / len(group)
            total += len(group) / len(confidences) * abs(mean_conf - accuracy)
    return total
```

### Answer
Two easy mistakes: letting a confidence of 1.0 fall outside the last bin, and dividing by zero for empty bins. ECE depends on the number of bins, so report it.

## Error bars from a bootstrap
function, comfortable

Write `bootstrap_ci(values, rounds=1000, seed=0)`: a 95% percentile bootstrap interval for the mean. Return `(low, high)`.

Resample the values with replacement, take the mean each time, sort the means, and read off the 2.5% and 97.5% positions.

### Starter
```python
import random

def bootstrap_ci(values, rounds=1000, seed=0):
    rng = random.Random(seed)
    # your code here
```

### Checks
```python
assert bootstrap_ci([3.0, 3.0, 3.0]) == (3.0, 3.0)
assert bootstrap_ci(list(range(50)))[0] < 24.5 < bootstrap_ci(list(range(50)))[1]
assert 6 < bootstrap_ci(list(range(50)))[1] - bootstrap_ci(list(range(50)))[0] < 10
assert bootstrap_ci([1.0, 2.0, 5.0], seed=1) == bootstrap_ci([1.0, 2.0, 5.0], seed=1)
```

### Solution
```python
import random

def bootstrap_ci(values, rounds=1000, seed=0):
    rng = random.Random(seed)
    means = sorted(
        sum(rng.choices(values, k=len(values))) / len(values) for _ in range(rounds)
    )
    return means[int(0.025 * rounds)], means[int(0.975 * rounds) - 1]
```

### Answer
Each resample has the same size as the data. The interval assumes the values are independent: with several measurements per subject, resample subjects instead.

## Merging tokens
function, starting out

Byte-pair encoding builds a vocabulary by merging the most common neighbouring pair again and again.

Write `merge(tokens, pair)`: go through a list of strings from left to right and join every occurrence of `pair` into one token.

### Starter
```python
def merge(tokens, pair):
    # your code here
```

### Checks
```python
assert merge(["l", "o", "w", "l", "o"], ("l", "o")) == ["lo", "w", "lo"]
assert merge(["a", "a", "a"], ("a", "a")) == ["aa", "a"]
assert merge(["a", "b"], ("b", "a")) == ["a", "b"]
assert merge([], ("a", "b")) == []
```

### Solution
```python
def merge(tokens, pair):
    out, i = [], 0
    while i < len(tokens):
        if tuple(tokens[i:i + 2]) == tuple(pair):
            out.append(tokens[i] + tokens[i + 1])
            i += 2
        else:
            out.append(tokens[i])
            i += 1
    return out
```

### Answer
The step of 2 after a merge matters: `a a a` becomes `aa a` and no letter is used twice.

## Warmup, then cosine
function, starting out

Write `lr_at(step, total, warmup, peak)`:

- for the first `warmup` steps the learning rate rises in a straight line from 0 to `peak`
- after that it follows half a cosine wave down to 0 at step `total`

### Starter
```python
import math

def lr_at(step, total, warmup, peak):
    # your code here
```

### Checks
```python
assert lr_at(0, 100, 10, 1.0) == 0.0
assert abs(lr_at(5, 100, 10, 1.0) - 0.5) < 1e-6
assert abs(lr_at(10, 100, 10, 1.0) - 1.0) < 1e-6
assert abs(lr_at(55, 100, 10, 1.0) - 0.5) < 1e-6
assert abs(lr_at(100, 100, 10, 1.0) - 0.0) < 1e-6
```

### Solution
```python
import math

def lr_at(step, total, warmup, peak):
    if step < warmup:
        return peak * step / warmup
    progress = (step - warmup) / (total - warmup)
    return peak * 0.5 * (1 + math.cos(math.pi * progress))
```

### Answer
Progress must run from 0 to 1 over the steps after the warmup. Using step / total instead makes the rate jump at the end of the warmup.

## One step of Adam
function, comfortable

Write `adam_step(w, grad, m, v, t, lr=0.1, b1=0.9, b2=0.999, eps=1e-8)` for a single number `w`. `t` starts at 1. Return `(w, m, v)`.

Remember the bias correction for `m` and `v`.

### Starter
```python
def adam_step(w, grad, m, v, t, lr=0.1, b1=0.9, b2=0.999, eps=1e-8):
    # your code here
```

### Checks
```python
assert abs(adam_step(1.0, 5.0, 0.0, 0.0, 1)[0] - 0.9) < 1e-6
assert abs(adam_step(1.0, 0.001, 0.0, 0.0, 1)[0] - 0.9) < 1e-4
assert abs(adam_step(1.0, 5.0, 0.0, 0.0, 1)[1] - 0.5) < 1e-6
assert abs(adam_step(1.0, 5.0, 0.0, 0.0, 1)[2] - 0.025) < 1e-6
```

### Solution
```python
def adam_step(w, grad, m, v, t, lr=0.1, b1=0.9, b2=0.999, eps=1e-8):
    m = b1 * m + (1 - b1) * grad
    v = b2 * v + (1 - b2) * grad**2
    m_hat = m / (1 - b1**t)
    v_hat = v / (1 - b2**t)
    return w - lr * m_hat / (v_hat**0.5 + eps), m, v
```

### Answer
The first step has size lr whatever the size of the gradient, because the corrected m and the root of the corrected v are both the size of the gradient. Without the correction the first steps would be the wrong size.

## Advantages for policy gradients
function, advanced

Generalised advantage estimation works backwards through an episode:

- `delta[t] = reward[t] + gamma * value[t+1] - value[t]`
- `advantage[t] = delta[t] + gamma * lam * advantage[t+1]`

Write `gae(rewards, values, gamma, lam)`. The episode ends after the last reward, so the value and the advantage after it are 0.

### Starter
```python
def gae(rewards, values, gamma, lam):
    # your code here
```

### Checks
```python
assert gae([1.0], [0.5], 0.9, 0.9) == [0.5]
assert gae([0.0, 0.0, 1.0], [0.0, 0.0, 0.0], 1.0, 1.0) == [1.0, 1.0, 1.0]
assert gae([1.0, 1.0], [0.0, 0.5], 1.0, 0.0) == [1.5, 0.5]
assert gae([0.0, 1.0], [0.0, 0.0], 0.5, 0.5) == [0.25, 1.0]
```

### Solution
```python
def gae(rewards, values, gamma, lam):
    advantages, following, next_value = [], 0.0, 0.0
    for reward, value in zip(reversed(rewards), reversed(values)):
        delta = reward + gamma * next_value - value
        following = delta + gamma * lam * following
        advantages.append(following)
        next_value = value
    return advantages[::-1]
```

### Answer
lam = 0 gives the one-step estimate (low variance, biased by the value function), and lam = 1 gives the full return minus the value (unbiased, high variance).

## Macro or micro?
function, comfortable

Write `macro_f1(truth, predicted)`: the F1 score of each class that appears in `truth`, averaged so that every class counts the same. A class that is never predicted correctly gets 0.

### Starter
```python
def macro_f1(truth, predicted):
    # your code here
```

### Checks
```python
assert macro_f1(["a", "b"], ["a", "b"]) == 1.0
assert abs(macro_f1(["a", "a", "a", "b"], ["a", "a", "a", "a"]) - 3 / 7) < 1e-6
assert macro_f1([0, 1], [1, 0]) == 0.0
```

### Solution
```python
def macro_f1(truth, predicted):
    scores = []
    for label in set(truth):
        hits = sum(t == p == label for t, p in zip(truth, predicted))
        total = truth.count(label) + predicted.count(label)
        scores.append(2 * hits / total)
    return sum(scores) / len(scores)
```

### Answer
F1 is 2 * hits / (actual + predicted). In the second check accuracy is 75%, but the macro F1 is only 0.43, because the rare class is never found.

## Contrastive loss for a batch
function, advanced

In a contrastive model such as CLIP, row i of `a` should match row i of `b` and no other row.

Write `info_nce(a, b, temperature=0.1)` in NumPy. Both have shape (N, D). Scale every row to length 1, compute all N x N similarities divided by the temperature, and return the mean cross-entropy with the matching row as the target (only in the direction from `a` to `b`).

### Starter
```python
import numpy as np

def info_nce(a, b, temperature=0.1):
    # your code here
```

### Checks
```python
assert info_nce(np.eye(4), np.eye(4)) < 1e-3
assert abs(info_nce(np.ones((4, 3)), np.ones((4, 3))) - np.log(4)) < 1e-6
assert info_nce(np.eye(4), np.eye(4)[::-1]) > 5
assert abs(info_nce(5 * np.eye(3), np.eye(3)) - info_nce(np.eye(3), np.eye(3))) < 1e-6
```

### Solution
```python
import numpy as np

def info_nce(a, b, temperature=0.1):
    a = a / np.linalg.norm(a, axis=1, keepdims=True)
    b = b / np.linalg.norm(b, axis=1, keepdims=True)
    logits = a @ b.T / temperature
    logits = logits - logits.max(axis=1, keepdims=True)
    log_probs = logits - np.log(np.exp(logits).sum(axis=1, keepdims=True))
    return -np.mean(np.diag(log_probs))
```

### Answer
It is ordinary classification where the classes are the other items in the batch, so a model that cannot tell them apart scores log(N). Larger batches make the task harder.

## Causal attention in NumPy
component, comfortable

Write `causal_attention(q, k, v)` for a single head. All three have shape (T, D), and the result has shape (T, D).

- scale the scores by the square root of D
- a position may only look at itself and at earlier positions
- use a softmax that is safe for large scores

### Starter
```python
import numpy as np

def causal_attention(q, k, v):
    # your code here
```

### Checks
```python
assert causal_attention(np.ones((5, 4)), np.ones((5, 4)), np.ones((5, 4))).shape == (5, 4)
assert np.allclose(causal_attention(np.zeros((3, 2)), np.zeros((3, 2)), np.array([[1.0, 0], [3, 0], [5, 0]]))[:, 0], [1, 2, 3])
assert np.allclose(causal_attention(np.eye(3), np.eye(3), np.eye(3))[0], [1, 0, 0])
assert np.isfinite(causal_attention(1e3 * np.eye(3), 1e3 * np.eye(3), np.eye(3))).all()
```

### Solution
```python
import numpy as np

def causal_attention(q, k, v):
    T, D = q.shape
    scores = q @ k.T / np.sqrt(D)
    scores = np.where(np.tril(np.ones((T, T), dtype=bool)), scores, -np.inf)
    scores = scores - scores.max(axis=1, keepdims=True)
    weights = np.exp(scores)
    weights = weights / weights.sum(axis=1, keepdims=True)
    return weights @ v
```

### Answer
The mask is applied to the scores before the softmax, as minus infinity. Setting the weights to 0 after the softmax leaves rows that no longer add up to 1.

## Beam search
component, advanced

Write `beam_search(step, start, width, length)`.

- `step(sequence)` returns a dictionary from next token to log-probability
- begin with the sequence `(start,)` and add `length` tokens
- after each step keep only the `width` sequences with the highest total log-probability
- return the best sequence as a tuple

### Starter
```python
import math

def beam_search(step, start, width, length):
    # your code here
```

### Checks
```python
table = {"s": {"a": 0.6, "b": 0.4}, "a": {"x": 0.5, "y": 0.5}, "b": {"x": 0.9, "y": 0.1}}
step = lambda seq: {t: math.log(p) for t, p in table[seq[-1]].items()}
assert beam_search(step, "s", 2, 2) == ("s", "b", "x")
assert beam_search(step, "s", 1, 2)[1] == "a"
assert beam_search(step, "s", 2, 1) == ("s", "a")
```

### Solution
```python
import math

def beam_search(step, start, width, length):
    beams = [((start,), 0.0)]
    for _ in range(length):
        grown = [
            (seq + (token,), score + logp)
            for seq, score in beams
            for token, logp in step(seq).items()
        ]
        beams = sorted(grown, key=lambda pair: -pair[1])[:width]
    return beams[0][0]
```

### Answer
In the example, greedy search takes `a` (0.6), but the best sequence is `b x` with 0.4 * 0.9 = 0.36, against 0.3 for either path through `a`. A beam of 2 finds it.

## Splits that respect the subject
component, comfortable

Several recordings come from the same person, so a random split would put the same person in train and test.

Write `group_folds(groups, k)`. `groups[i]` is the person that sample i belongs to. Return a list of k lists of sample indices (the test folds):

- every sample is in exactly one fold
- all samples of a person are in the same fold
- keep the folds balanced: go through the people from most to fewest samples, and give each to the fold that is smallest so far

### Starter
```python
def group_folds(groups, k):
    # your code here
```

### Checks
```python
folds = group_folds(["a", "a", "a", "b", "b", "c", "d"], 2)
assert sorted(i for fold in folds for i in fold) == [0, 1, 2, 3, 4, 5, 6]
assert sorted(len(fold) for fold in folds) == [3, 4]
assert any(sorted(fold) == [0, 1, 2] or set(fold) >= {0, 1, 2} for fold in folds)
assert len(group_folds([1, 2, 3], 3)) == 3
```

### Solution
```python
def group_folds(groups, k):
    members = {}
    for i, group in enumerate(groups):
        members.setdefault(group, []).append(i)
    folds = [[] for _ in range(k)]
    for indices in sorted(members.values(), key=len, reverse=True):
        min(folds, key=len).extend(indices)
    return folds
```

### Answer
With a random split the model can recognise the person instead of the condition, so the test score is too good. The same idea applies to hospitals, documents or video clips.

## Counting word errors
component, advanced

Word error rate is the smallest number of inserted, deleted or replaced words that turns the prediction into the reference, divided by the length of the reference.

Write `word_error_rate(reference, prediction)` for two strings.

### Starter
```python
def word_error_rate(reference, prediction):
    # your code here
```

### Checks
```python
assert word_error_rate("the cat sat", "the cat sat") == 0.0
assert abs(word_error_rate("the cat sat", "the bat sat") - 1 / 3) < 1e-6
assert abs(word_error_rate("the cat sat down", "cat sat") - 0.5) < 1e-6
assert word_error_rate("hello", "oh hello there") == 2.0
```

### Solution
```python
def word_error_rate(reference, prediction):
    ref, hyp = reference.split(), prediction.split()
    row = list(range(len(hyp) + 1))
    for i, word in enumerate(ref, start=1):
        previous, row = row, [i]
        for j, other in enumerate(hyp, start=1):
            row.append(min(
                previous[j] + 1,
                row[j - 1] + 1,
                previous[j - 1] + (word != other),
            ))
    return row[-1] / len(ref)
```

### Answer
This is edit distance over words, solved with dynamic programming. The rate can be above 1, as in the last check, because extra words count as errors.

## A tiny autograd engine
build, advanced

Build the heart of an automatic differentiation library: a class `Value` that holds one number and remembers how it was made.

- `Value(3.0)` has `.data` and `.grad` (0.0 at first)
- `+` and `*` between two Values give a new Value
- `.backward()` on the result fills in `.grad` for every Value that was used, with the chain rule

Take care with a Value that is used twice, as in `a * a`.

### Starter
```python
class Value:
    def __init__(self, data, parents=()):
        self.data = data
        self.grad = 0.0
        self.parents = parents  # pairs of (Value, local derivative)

    # your code here
```

### Checks
```python
a, b = Value(2.0), Value(3.0)
c = a * b + a
c.backward()
assert c.data == 8.0
assert a.grad == 4.0
assert b.grad == 2.0
d = Value(5.0)
(d * d).backward()
assert d.grad == 10.0
```

### Solution
```python
class Value:
    def __init__(self, data, parents=()):
        self.data = data
        self.grad = 0.0
        self.parents = parents  # pairs of (Value, local derivative)

    def __add__(self, other):
        return Value(self.data + other.data, ((self, 1.0), (other, 1.0)))

    def __mul__(self, other):
        return Value(self.data * other.data, ((self, other.data), (other, self.data)))

    def backward(self):
        order, seen = [], set()

        def visit(node):
            if id(node) not in seen:
                seen.add(id(node))
                for parent, _ in node.parents:
                    visit(parent)
                order.append(node)

        visit(self)
        self.grad = 1.0
        for node in reversed(order):
            for parent, slope in node.parents:
                parent.grad += slope * node.grad
```

### Answer
Two ideas carry it: gradients are added up (+=), because a value can reach the result by several paths, and nodes are visited in reverse topological order, so a node's gradient is complete before it is passed on.

## Logistic regression from scratch
build, comfortable

Without any library, write `train(xs, ys, lr=0.5, steps=2000)` for logistic regression. Each x is a list of numbers, each y is 0 or 1. Return `(weights, bias)`.

Also write `predict(x, weights, bias)`, which returns the probability of class 1.

Use gradient descent on the mean cross-entropy. Work out the gradient by hand first: it is simpler than it looks.

### Starter
```python
import math

def predict(x, weights, bias):
    # your code here

def train(xs, ys, lr=0.5, steps=2000):
    # your code here
```

### Checks
```python
xs, ys = [[0.0, 0.0], [0.0, 1.0], [1.0, 0.0], [1.0, 1.0]], [0, 1, 1, 1]
weights, bias = train(xs, ys)
assert predict([1.0], [0.0], 0.0) == 0.5
assert [round(predict(x, weights, bias)) for x in xs] == ys
assert predict([1.0, 1.0], weights, bias) > 0.99
```

### Solution
```python
import math

def predict(x, weights, bias):
    z = sum(w * v for w, v in zip(weights, x)) + bias
    return 1 / (1 + math.exp(-z))

def train(xs, ys, lr=0.5, steps=2000):
    weights, bias = [0.0] * len(xs[0]), 0.0
    for _ in range(steps):
        errors = [predict(x, weights, bias) - y for x, y in zip(xs, ys)]
        for j in range(len(weights)):
            weights[j] -= lr * sum(e * x[j] for e, x in zip(errors, xs)) / len(xs)
        bias -= lr * sum(errors) / len(xs)
    return weights, bias
```

### Answer
The derivatives of the sigmoid and of the log cancel, so the gradient for weight j is the mean of (prediction - label) * x[j]. All errors must be computed before any weight changes. The data here can be separated, so the weights would keep growing if training went on, which is one reason to add regularisation.
